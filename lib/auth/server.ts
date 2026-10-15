import { cookies } from 'next/headers';
import { SESSION_COOKIE, SessionUser, verifySessionToken } from './session';
import { usesSupabaseAuth } from '@/backend/src/auth/supabase-auth';
import { serverSupabase } from '@/lib/supabase/server';

/** Base URL du backend pour les appels server-side (route handlers, RSC). */
export function getServerApiBase(): string {
  const configured = process.env.BACKEND_INTERNAL_URL?.trim();
  const origin = process.env.BACKEND_ORIGIN?.trim().replace(/\/$/, '');
  return (configured || (origin ? origin + '/api' : 'http://127.0.0.1:3001/api')).replace(/\/$/, '');
}

/** Token JWT brut de la session courante (ou null). */
export async function getSessionToken(): Promise<string | null> {
  if (usesSupabaseAuth()) {
    const client = await serverSupabase();
    const { data } = await client.auth.getSession();
    return data.session?.access_token ?? null;
  }
  const store = await cookies();
  return store.get(SESSION_COOKIE)?.value ?? null;
}

/** Utilisateur de la session courante côté serveur (ou null). */
export async function getSession(): Promise<SessionUser | null> {
  return verifySessionToken(await getSessionToken());
}
