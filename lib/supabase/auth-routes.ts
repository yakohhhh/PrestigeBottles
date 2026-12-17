import { NextRequest, NextResponse } from 'next/server';
import type { CookieOptions } from '@supabase/ssr';
import { isAuthRetryableFetchError } from '@supabase/supabase-js';
import { createSupabaseServerClient, googleAvailable, SUPABASE_COOKIE, SUPABASE_FETCH_TIMEOUT_MS, boundedCookieOptions, supabaseCookieOptions } from './server';
import { assertSupabaseSuccess, supabaseUser } from '@/backend/src/auth/supabase-auth';
import { RegisterDto } from '@/backend/src/auth/dto/register.dto';
import { registrationConsent } from '@/backend/src/auth/consent';
import { LoginDto } from '@/backend/src/auth/dto/login.dto';
import { UpdateProfileDto } from '@/backend/src/auth/dto/update-profile.dto';
import { ChangePasswordDto } from '@/backend/src/auth/dto/change-password.dto';
import { ForgotPasswordDto, ResetPasswordDto } from '@/backend/src/auth/dto/password-reset.dto';
import { limitResetRequest } from '@/lib/server/reset-request-limit';
import { changeSupabasePassword } from '@/backend/src/auth/supabase-auth';
import { readJsonBody, validateDto } from '@/lib/server/validation';
import { limitEmbeddedRequest } from '@/lib/server/embedded-rate-limit';
import { sharedLoginLockout } from '@/backend/src/auth/login-lockout';
import { limitShared } from '@/backend/src/common/shared-rate-limit';
import { rateLimitKey } from '@/backend/src/common/client-key';
import { getTrustedClientIp } from '@/lib/auth/client-ip';
import { RESET_PASSWORD_PATH, safeCallbackUrl } from '@/lib/safe-callback-url';
import { isLocale, LOCALE_COOKIE, LOCALE_COOKIE_MAX_AGE, resolveLocale } from '@/i18n/locale';

type Operation = 'login' | 'register' | 'logout' | 'profile' | 'password' | 'google' | 'forgot-password' | 'reset-password';

export function routeSupabase(request: NextRequest) {
  const pending = new Map<string, { name: string; value: string; options: CookieOptions }>();
  const client = createSupabaseServerClient({
    getAll: () => request.cookies.getAll(),
    setAll: (values) => values.forEach((cookie) => {
      request.cookies.set(cookie.name, cookie.value);
      pending.set(cookie.name, cookie);
    }),
  });
  function finish(response: NextResponse) {
    pending.forEach(({ name, value, options }) => response.cookies.set(name, value, boundedCookieOptions(options)));
    response.headers.set('Cache-Control', 'private, no-store, max-age=0');
    response.headers.set('Pragma', 'no-cache');
    response.headers.set('Expires', '0');
    return response;
  }
  /** Oublie les cookies posés par le SDK pendant la requête (déconnexion). */
  const discard = () => pending.clear();
  return { client, finish, discard };
}

/** Langue de la requête (#203), enregistrée dans `user_metadata.locale` pour les e-mails. */
export function requestLocale(request: NextRequest) {
  return resolveLocale(request.cookies.get(LOCALE_COOKIE)?.value, request.headers.get('accept-language'));
}

/** Durée pendant laquelle une session ouverte par un lien de réinitialisation peut changer le mot de passe. */
export const RECOVERY_SESSION_MAX_AGE_MS = 15 * 60 * 1000;

/**
 * Le jeton a déjà été validé par Supabase (`getUser`) : on lit seulement sa
 * méthode d'authentification (`amr`) pour vérifier qu'il vient d'un lien de
 * réinitialisation récent.
 */
export function isRecentRecoverySession(accessToken: string | undefined, now = Date.now()): boolean {
  if (!accessToken) return false;
  try {
    const payload = JSON.parse(Buffer.from(accessToken.split('.')[1] ?? '', 'base64url').toString('utf8')) as {
      amr?: { method?: unknown; timestamp?: unknown }[];
    };
    return (payload.amr ?? []).some(({ method, timestamp }) => method === 'recovery' && typeof timestamp === 'number' &&
      now - timestamp * 1000 <= RECOVERY_SESSION_MAX_AGE_MS && timestamp * 1000 <= now + 60_000);
  } catch {
    return false;
  }
}

/**
 * Explicit origin check complements SameSite cookies for login/logout CSRF.
 * Self-hosted, Next builds nextUrl from localhost whatever the requested host
 * (127.0.0.1, LAN address): also compare with Host, as Server Actions do.
 */
export function sameOrigin(request: NextRequest): boolean {
  const origin = request.headers.get('origin');
  return request.headers.get('sec-fetch-site') !== 'cross-site' &&
    (!origin || origin === request.nextUrl.origin || origin === `${request.nextUrl.protocol}//${request.headers.get('host')}`);
}

/** Supprime les cookies de session Supabase (fragments compris) et du mode démo. */
export function clearAuthCookies(request: NextRequest, response: NextResponse): void {
  for (const cookie of request.cookies.getAll()) {
    if (cookie.name === SUPABASE_COOKIE || cookie.name.startsWith(`${SUPABASE_COOKIE}.`) || cookie.name.startsWith(`${SUPABASE_COOKIE}-`)) {
      response.cookies.set(cookie.name, '', { ...supabaseCookieOptions(), maxAge: 0 });
    }
  }
  response.cookies.delete('pb_session');
}

export async function supabaseAuthRoute(request: NextRequest, operation: Operation): Promise<NextResponse> {
  if (!sameOrigin(request)) return NextResponse.json({ message: 'Origine non autorisée' }, { status: 403 });
  let finish = (response: NextResponse) => response;
  try {
    limitEmbeddedRequest(getTrustedClientIp(request), `auth/${operation === 'password' ? 'change-password' : operation}`);
    const route = routeSupabase(request);
    const { client } = route;
    finish = route.finish;
    if (operation === 'logout') {
      const { error } = await client.auth.signOut({ scope: 'local' });
      // La session locale est toujours fermée, même si Supabase est injoignable :
      // sur un poste partagé, l'utilisateur ne doit pas rester connecté. Un jeton
      // rafraîchi pendant signOut ne doit pas remplacer les suppressions ci-dessous.
      route.discard();
      const response = NextResponse.json(error ? { ok: true, revoked: false } : { ok: true });
      if (error) console.warn('[auth] Supabase logout failed; local session cleared without revoking the refresh token.');
      clearAuthCookies(request, response);
      return finish(response);
    }
    const input = await readJsonBody(request);
    if (operation === 'google') {
      if (!await googleAvailable()) return finish(NextResponse.json({ message: 'La connexion Google est temporairement indisponible.' }, { status: 503 }));
      const callback = new URL('/api/auth/callback', request.url);
      callback.searchParams.set('next', safeCallbackUrl(typeof input.callbackUrl === 'string' ? input.callbackUrl : undefined));
      const { data, error } = await client.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: callback.toString(), skipBrowserRedirect: true } });
      assertSupabaseSuccess(error);
      return finish(NextResponse.json({ url: data.url }));
    }
    if (operation === 'login') {
      const body = await validateDto(LoginDto, input);
      // Même verrou IP + compte que le mode local et `/backend-api/auth/login` (#63) :
      // Supabase ne verrouille pas un compte après plusieurs échecs.
      const ip = getTrustedClientIp(request);
      // Quota partagé entre instances (#211) : la route réellement utilisée par le formulaire.
      await limitShared('auth/login', rateLimitKey(ip));
      const attempt = sharedLoginLockout().begin(ip, body.email);
      try {
        const { data, error } = await client.auth.signInWithPassword({ email: body.email.trim().toLowerCase(), password: body.password });
        if (error?.code === 'invalid_credentials') attempt.fail();
        assertSupabaseSuccess(error);
        attempt.succeed();
        const response = NextResponse.json({ user: supabaseUser(data.user!) });
        // Le compte garde la langue choisie (#203), d'un navigateur à l'autre.
        const locale = data.user?.user_metadata?.locale;
        if (isLocale(locale)) response.cookies.set(LOCALE_COOKIE, locale, { path: '/', maxAge: LOCALE_COOKIE_MAX_AGE, sameSite: 'lax', secure: process.env.NODE_ENV === 'production' });
        return finish(response);
      } finally {
        attempt.end();
      }
    }
    if (operation === 'forgot-password') {
      const body = await validateDto(ForgotPasswordDto, { ...input, email: typeof input.email === 'string' ? input.email.trim() : input.email });
      const email = body.email.toLowerCase();
      const ip = getTrustedClientIp(request);
      limitResetRequest(email, ip, { knownClient: sharedLoginLockout().isKnownClient(ip, email) });
      // Le lien ramène au callback PKCE commun, puis à la page de nouveau mot de passe.
      const callback = new URL('/api/auth/callback', request.url);
      callback.searchParams.set('next', RESET_PASSWORD_PATH);
      const startedAt = Date.now();
      const { error } = await client.auth.resetPasswordForEmail(email, { redirectTo: callback.toString() });
      if (error) {
        // Supabase ne limite et n'envoie d'e-mail que pour un compte existant : propager
        // ses erreurs (429 par compte, échec SMTP) révélerait l'existence du compte.
        // Seule une panne de connexion rapide, indépendante du compte, est signalée :
        // une réponse trop lente a pu être retardée par l'envoi de l'e-mail, donc
        // seulement pour un compte existant.
        const outage = isAuthRetryableFetchError(error) && Date.now() - startedAt < SUPABASE_FETCH_TIMEOUT_MS / 2;
        if (outage) assertSupabaseSuccess(error);
        console.warn('[auth] password recovery request not sent:', error.code ?? error.status);
      }
      return finish(NextResponse.json({ ok: true }, { status: 202 }));
    }
    if (operation === 'register') {
      const { callbackUrl, ...fields } = input;
      const body = await validateDto(RegisterDto, fields);
      const callback = new URL('/api/auth/callback', request.url);
      callback.searchParams.set('next', safeCallbackUrl(typeof callbackUrl === 'string' ? callbackUrl : undefined));
      const { data, error } = await client.auth.signUp({
        email: body.email.trim().toLowerCase(), password: body.password,
        options: { data: { name: body.name.trim(), locale: requestLocale(request), ...registrationConsent(body) }, emailRedirectTo: callback.toString() },
      });
      assertSupabaseSuccess(error);
      // Supabase deliberately gives the same response for an existing confirmed account.
      return finish(NextResponse.json(data.session && data.user ? { user: supabaseUser(data.user), requiresEmailConfirmation: false } :
        { requiresEmailConfirmation: true }, { status: 201 }));
    }
    const { data: identity, error: identityError } = await client.auth.getUser();
    if (identityError || !identity.user) return finish(NextResponse.json({ message: 'Non authentifié' }, { status: 401 }));
    if (operation === 'profile') {
      const body = await validateDto(UpdateProfileDto, input);
      const { data, error } = await client.auth.updateUser({ data: { name: body.name.trim() } });
      assertSupabaseSuccess(error);
      return finish(NextResponse.json({ user: supabaseUser(data.user!) }));
    }
    if (operation === 'reset-password') {
      const body = await validateDto(ResetPasswordDto, input);
      const { data } = await client.auth.getSession();
      // Sans mot de passe actuel, seule une session ouverte par le lien reçu par
      // e-mail, et depuis peu, peut définir un nouveau mot de passe. Les autres
      // sessions passent par le changement de mot de passe du profil.
      if (!isRecentRecoverySession(data.session?.access_token)) {
        return finish(NextResponse.json({ message: 'Ouvrez le lien de réinitialisation reçu par e-mail pour choisir un nouveau mot de passe.' }, { status: 403 }));
      }
      const { error } = await client.auth.updateUser({ password: body.newPassword });
      assertSupabaseSuccess(error);
      return finish(NextResponse.json({ ok: true }));
    }
    const body = await validateDto(ChangePasswordDto, input);
    const { data } = await client.auth.getSession();
    await changeSupabasePassword(data.session!.access_token, body.currentPassword, body.newPassword);
    return finish(NextResponse.json({ ok: true }));
  } catch (error) {
    const failure = error as { getStatus?: () => number; getResponse?: () => unknown };
    const status = failure?.getStatus?.() ?? 503;
    const data = failure?.getResponse?.();
    const response = NextResponse.json(typeof data === 'object' && data ? data :
      { message: status === 503 ? 'Authentification temporairement indisponible' : 'Demande invalide' }, { status });
    if (status === 429) response.headers.set('Retry-After', String((data as { retryAfter?: number })?.retryAfter ?? 60));
    response.headers.set('Cache-Control', 'private, no-store');
    return finish(response);
  }
}
