import { createServerClient, type CookieMethodsServer } from '@supabase/ssr';
import { cookies } from 'next/headers';
import type { NextRequest } from 'next/server';
import { supabaseConfig, usesSupabaseAuth } from '@/backend/src/auth/supabase-auth';
import { SESSION_MAX_AGE_SECONDS } from '@/lib/auth/session';

export const SUPABASE_COOKIE = 'pb_auth';

export function supabaseCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax' as const,
    path: '/',
  };
}

/**
 * Cookies renouvelés à chaque rafraîchissement de session : sans activité
 * pendant 7 jours (comme les sessions locales), il faut se reconnecter.
 * @supabase/ssr impose 400 jours quelle que soit l'option `maxAge` ; la durée
 * est donc bornée au moment de poser chaque cookie. Une suppression (maxAge 0)
 * est conservée telle quelle.
 */
export function boundedCookieOptions<T extends { maxAge?: number }>(options: T): T {
  return options.maxAge !== undefined && options.maxAge > SESSION_MAX_AGE_SECONDS
    ? { ...options, maxAge: SESSION_MAX_AGE_SECONDS }
    : options;
}

/** Délai maximal d'un appel à Supabase Auth depuis le serveur. */
export const SUPABASE_FETCH_TIMEOUT_MS = 10_000;

/** Server-only auth: browser code calls our routes and never reads tokens. */
export function createSupabaseServerClient(cookieMethods: CookieMethodsServer) {
  const { url, key } = supabaseConfig();
  return createServerClient(url, key, {
    cookieOptions: { name: SUPABASE_COOKIE, ...supabaseCookieOptions() },
    cookies: cookieMethods,
    global: { fetch: (input, init) => fetch(input, { ...init, cache: 'no-store', signal: AbortSignal.timeout(SUPABASE_FETCH_TIMEOUT_MS) }) },
  });
}

export async function serverSupabase() {
  const store = await cookies();
  return createSupabaseServerClient({
    getAll: () => store.getAll(),
    setAll: (values) => {
      // Server Components are read-only. Proxy performs refresh before rendering.
      try { values.forEach(({ name, value, options }) => store.set(name, value, boundedCookieOptions(options))); } catch { /* read-only render */ }
    },
  });
}

/** Extract only the token; callers still verify it before authorizing any operation. */
export async function requestAccessToken(request: NextRequest): Promise<string | undefined> {
  const authorization = request.headers.get('authorization');
  if (authorization?.startsWith('Bearer ')) return authorization.slice(7);
  if (!usesSupabaseAuth()) return request.cookies.get('pb_session')?.value;
  const client = createSupabaseServerClient({ getAll: () => request.cookies.getAll(), setAll: () => {} });
  const { data } = await client.auth.getSession();
  return data.session?.access_token;
}

let googleSetting: { url: string; value: boolean; expiresAt: number } | undefined;

/**
 * Le fournisseur Google est-il activé ? Lu dans les réglages publics de Supabase
 * et mis en cache (5 min, 1 min en cas d'échec) : les pages /login et /register
 * n'ajoutent pas un appel réseau à chaque affichage.
 */
export async function googleAvailable(): Promise<boolean> {
  if (!usesSupabaseAuth()) return false;
  let url: string;
  let key: string;
  try { ({ url, key } = supabaseConfig()); } catch { return false; }
  if (googleSetting && googleSetting.url === url && googleSetting.expiresAt > Date.now()) return googleSetting.value;
  let value = false;
  let ok = false;
  try {
    const response = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: key }, cache: 'no-store', signal: AbortSignal.timeout(5000) });
    if (response.ok) {
      const settings = await response.json();
      value = settings.external?.google === true;
      ok = true;
    }
  } catch { /* Réglages indisponibles : bouton désactivé jusqu'au prochain essai. */ }
  googleSetting = { url, value, expiresAt: Date.now() + (ok ? 300_000 : 60_000) };
  return value;
}
