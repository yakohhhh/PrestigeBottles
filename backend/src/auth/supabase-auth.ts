import { createClient, AuthApiError, type AuthError, type User } from '@supabase/supabase-js';
import { HttpException } from '@nestjs/common';
import type { AuthenticatedUser } from './constants';

function runtimeEnv(name: string): string | undefined {
  // Reflect keeps Next's static NEXT_PUBLIC_* replacement out of this server-only lookup.
  return Reflect.get(process.env, name);
}

/** Any partial configuration selects Supabase too: never silently fall back to demo auth. */
export function usesSupabaseAuth(): boolean {
  return Boolean(runtimeEnv('NEXT_PUBLIC_SUPABASE_URL') || runtimeEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY'));
}

export function supabaseConfig() {
  // Server runtime values, including when Next was built with different local settings.
  const url = runtimeEnv('NEXT_PUBLIC_SUPABASE_URL')?.trim();
  const key = runtimeEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY')?.trim();
  if (!url || !key || key.startsWith('sb_secret_')) throw new Error('Supabase public configuration is missing or invalid');
  const parsed = new URL(url);
  if (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(parsed.hostname))) {
    throw new Error('Supabase requires HTTPS outside localhost');
  }
  return { url: parsed.origin, key };
}

/** New client per operation; no session shared between users or serverless requests. */
export function supabaseClient(accessToken?: string) {
  const { url, key } = supabaseConfig();
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: {
      fetch: (input, init) => fetch(input, { ...init, cache: 'no-store', signal: AbortSignal.timeout(10000) }),
      ...(accessToken ? { headers: { Authorization: `Bearer ${accessToken}` } } : {}),
    },
  });
}

export function supabaseUser(user: User): AuthenticatedUser {
  return {
    id: user.id,
    email: user.email ?? '',
    name: typeof user.user_metadata?.name === 'string' ? user.user_metadata.name :
      typeof user.user_metadata?.full_name === 'string' ? user.user_metadata.full_name : '',
    // user_metadata is writable by the user; it must NEVER grant privileges.
    role: user.app_metadata?.role === 'admin' ? 'admin' : 'user',
  };
}

export async function verifySupabaseToken(token: string): Promise<AuthenticatedUser | null> {
  try {
    const { data, error } = await supabaseClient().auth.getUser(token);
    return !error && data.user && !data.user.is_anonymous && data.user.email_confirmed_at
      ? supabaseUser(data.user) : null;
  } catch { return null; }
}

/** Codes d'erreur Supabase Auth traduits en statuts et messages exploitables par l'interface. */
// `code` : seulement pour les erreurs sans rapport avec l'existence d'un compte ; l'interface le traduit (#203).
const KNOWN_ERRORS: Record<string, { status: number; message: string; code?: string }> = {
  email_not_confirmed: { status: 403, message: 'Confirmez votre adresse email avant de vous connecter.' },
  invalid_credentials: { status: 401, message: 'Email ou mot de passe incorrect' },
  weak_password: { status: 400, message: 'Mot de passe trop faible : choisissez un mot de passe plus long et moins courant.', code: 'weak_password' },
  same_password: { status: 400, message: 'Le nouveau mot de passe doit être différent de l’actuel.', code: 'same_password' },
  // Message volontairement neutre : ne pas confirmer qu'un compte existe.
  user_already_exists: { status: 409, message: 'Impossible de créer un compte avec cette adresse.' },
  email_exists: { status: 409, message: 'Impossible de créer un compte avec cette adresse.' },
  over_email_send_rate_limit: { status: 429, message: 'Trop de tentatives. Veuillez patienter.' },
  over_request_rate_limit: { status: 429, message: 'Trop de tentatives. Veuillez patienter.' },
};

export function assertSupabaseSuccess(error: AuthError | null): void {
  if (!error) return;
  const known = error.code ? KNOWN_ERRORS[error.code] : undefined;
  const status = known?.status ?? (error.status === 429 ? 429 : !error.status || error.status >= 500 ? 503 : 400);
  const message = known?.message ?? (status === 429 ? 'Trop de tentatives. Veuillez patienter.' :
    status === 503 ? 'Authentification temporairement indisponible' : 'Impossible de terminer cette demande.');
  throw new HttpException({ statusCode: status, message, ...(known?.code && { code: known.code }) }, status);
}

/**
 * Le jeton d'accès n'est pas renvoyé : cette route est aussi joignable avec le
 * seul cookie HttpOnly (`/backend-api/auth/profile`), et un script de la page
 * ne doit jamais pouvoir récupérer un jeton Supabase (#142).
 */
export async function updateSupabaseProfile(token: string, name: string) {
  const user = await updateSupabaseUser(token, { data: { name: name.trim() } });
  return { user: supabaseUser(user) };
}

async function updateSupabaseUser(token: string, attributes: { data?: { name: string }; password?: string }): Promise<User> {
  // The Nest/mobile API receives an access token, not an SSR refresh session.
  const { url, key } = supabaseConfig();
  const response = await fetch(`${url}/auth/v1/user`, {
    method: 'PUT', headers: { apikey: key, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(attributes), cache: 'no-store', signal: AbortSignal.timeout(10000),
  });
  const data = await response.json();
  // Sans en-tête de version d'API, GoTrue renvoie le code d'erreur dans `error_code`
  // (et le statut HTTP numérique dans `code`).
  const code = typeof data.error_code === 'string' ? data.error_code : typeof data.code === 'string' ? data.code : undefined;
  if (!response.ok) assertSupabaseSuccess(new AuthApiError('Auth update failed', response.status, code));
  return data as User;
}

/** Vérifie le mot de passe dans un client isolé, sans remplacer la session du navigateur. */
export async function verifySupabasePassword(email: string, password: string): Promise<void> {
  const verification = supabaseClient();
  const { error } = await verification.auth.signInWithPassword({ email, password });
  assertSupabaseSuccess(error);
  await verification.auth.signOut({ scope: 'local' });
}

/** Données du compte détenues par Supabase Auth, pour l'export (#262). */
export async function supabaseAccountData(token: string) {
  const { data, error } = await supabaseClient().auth.getUser(token);
  assertSupabaseSuccess(error);
  const user = data.user!;
  return {
    ...supabaseUser(user),
    telephone: user.phone || null,
    creeLe: user.created_at,
    emailConfirmeLe: user.email_confirmed_at ?? null,
    derniereConnexionLe: user.last_sign_in_at ?? null,
    // Nom, déclaration de majorité et consentement marketing horodatés (#206).
    informations: user.user_metadata,
    fournisseurs: (user.identities ?? []).map(({ provider, identity_data, created_at }) => ({ provider, identity_data, created_at })),
  };
}

export async function changeSupabasePassword(token: string, currentPassword: string, newPassword: string) {
  const user = await verifySupabaseToken(token);
  if (!user) throw new HttpException('Non authentifié', 401);
  await verifySupabasePassword(user.email, currentPassword);
  await updateSupabaseUser(token, { password: newPassword });
}
