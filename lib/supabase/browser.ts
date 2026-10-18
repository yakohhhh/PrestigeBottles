import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/**
 * Client Supabase du navigateur, réservé au temps réel des tables PUBLIQUES
 * (marché, catalogue, annonces actives).
 *
 * Décision de sécurité #142 : le navigateur ne lit ni ne reçoit jamais le
 * jeton d'accès de l'utilisateur. Le client n'utilise donc que la clé
 * publishable, sans session (rien n'est écrit dans localStorage), et la RLS
 * ne lui diffuse que les lignes visibles par le rôle `anon`. La cave privée
 * est synchronisée autrement (voir `lib/realtime/cellar.ts`).
 *
 * `null` quand Supabase n'est pas configuré : les hooks temps réel passent
 * alors en actualisation périodique.
 */

let client: SupabaseClient | null | undefined;

export function getBrowserSupabase(): SupabaseClient | null {
  if (typeof window === 'undefined') return null;
  if (client !== undefined) return client;

  // Références littérales : Next n'inline que `process.env.NEXT_PUBLIC_*` écrit en toutes lettres.
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
  if (!url || !key) {
    client = null;
    return client;
  }

  try {
    client = createClient(url, key, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
      realtime: { params: { eventsPerSecond: 5 } },
    });
  } catch {
    // URL invalide : on dégrade en actualisation périodique plutôt que de casser la page.
    client = null;
  }
  return client;
}

/** Tests uniquement : oublie le singleton pour relire l'environnement. */
export function resetBrowserSupabase(): void {
  client = undefined;
}
