import { createServerClient, type CookieMethodsServer } from '@supabase/ssr';
import { cookies } from 'next/headers';
import type { NextRequest } from 'next/server';
import { supabaseConfig, usesSupabaseAuth } from '@/backend/src/auth/supabase-auth';

export const SUPABASE_COOKIE = 'pb_auth';

/** Server-only auth: browser code calls our routes and never reads tokens. */
export function createSupabaseServerClient(cookieMethods: CookieMethodsServer) {
  const { url, key } = supabaseConfig();
  return createServerClient(url, key, {
    cookieOptions: { name: SUPABASE_COOKIE, httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/' },
    cookies: cookieMethods,
    global: { fetch: (input, init) => fetch(input, { ...init, cache: 'no-store', signal: AbortSignal.timeout(10000) }) },
  });
}

export async function serverSupabase() {
  const store = await cookies();
  return createSupabaseServerClient({
    getAll: () => store.getAll(),
    setAll: (values) => {
      // Server Components are read-only. Proxy performs refresh before rendering.
      try { values.forEach(({ name, value, options }) => store.set(name, value, options)); } catch { /* read-only render */ }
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

export async function googleAvailable(): Promise<boolean> {
  if (!usesSupabaseAuth()) return false;
  try {
    const { url, key } = supabaseConfig();
    const response = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: key }, cache: 'no-store', signal: AbortSignal.timeout(5000) });
    if (!response.ok) return false;
    const settings = await response.json();
    return settings.external?.google === true;
  } catch { return false; }
}
