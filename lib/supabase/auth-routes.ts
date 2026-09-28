import { NextRequest, NextResponse } from 'next/server';
import type { CookieOptions } from '@supabase/ssr';
import { createSupabaseServerClient, googleAvailable } from './server';
import { assertSupabaseSuccess, supabaseUser } from '@/backend/src/auth/supabase-auth';
import { RegisterDto } from '@/backend/src/auth/dto/register.dto';
import { LoginDto } from '@/backend/src/auth/dto/login.dto';
import { UpdateProfileDto } from '@/backend/src/auth/dto/update-profile.dto';
import { ChangePasswordDto } from '@/backend/src/auth/dto/change-password.dto';
import { changeSupabasePassword } from '@/backend/src/auth/supabase-auth';
import { readJsonBody, validateDto } from '@/lib/server/validation';
import { limitEmbeddedRequest } from '@/lib/server/embedded-rate-limit';
import { getTrustedClientIp } from '@/lib/auth/client-ip';
import { safeCallbackUrl } from '@/lib/safe-callback-url';

type Operation = 'login' | 'register' | 'logout' | 'profile' | 'password' | 'google';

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
    pending.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
    response.headers.set('Cache-Control', 'private, no-store, max-age=0');
    response.headers.set('Pragma', 'no-cache');
    response.headers.set('Expires', '0');
    return response;
  }
  return { client, finish };
}

/** Explicit origin check complements SameSite cookies for login/logout CSRF. */
export function sameOrigin(request: NextRequest): boolean {
  const origin = request.headers.get('origin');
  return request.headers.get('sec-fetch-site') !== 'cross-site' && (!origin || origin === request.nextUrl.origin);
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
      assertSupabaseSuccess(error);
      const response = NextResponse.json({ ok: true });
      response.cookies.delete('pb_session');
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
      const { data, error } = await client.auth.signInWithPassword({ email: body.email.trim().toLowerCase(), password: body.password });
      assertSupabaseSuccess(error);
      return finish(NextResponse.json({ user: supabaseUser(data.user!) }));
    }
    if (operation === 'register') {
      const { callbackUrl, ...fields } = input;
      const body = await validateDto(RegisterDto, fields);
      const callback = new URL('/api/auth/callback', request.url);
      callback.searchParams.set('next', safeCallbackUrl(typeof callbackUrl === 'string' ? callbackUrl : undefined));
      const { data, error } = await client.auth.signUp({
        email: body.email.trim().toLowerCase(), password: body.password,
        options: { data: { name: body.name.trim() }, emailRedirectTo: callback.toString() },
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
