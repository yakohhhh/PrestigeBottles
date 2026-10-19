import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { supabaseConfig, usesSupabaseAuth } from '../auth/supabase-auth';

/**
 * Accès base de données côté serveur (NestJS et backend embarqué).
 *
 * La clé secrète du projet (`SUPABASE_SECRET_KEY`, format `sb_secret_…`, ou
 * l'ancienne `SUPABASE_SERVICE_ROLE_KEY`) contourne la RLS : elle ne quitte
 * jamais le serveur et chaque requête des services filtre explicitement par
 * propriétaire. Sans cette clé, les services restent en mémoire (dev, tests).
 */

function runtimeEnv(name: string): string | undefined {
  // Reflect évite le remplacement statique de Next sur process.env.
  const value = Reflect.get(process.env, name);
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

export function databaseSecretKey(): string | undefined {
  return runtimeEnv('SUPABASE_SECRET_KEY') ?? runtimeEnv('SUPABASE_SERVICE_ROLE_KEY');
}

/**
 * Persistance Supabase active : URL publique + clé secrète. Les données
 * personnelles exigent en plus l'authentification Supabase (identifiants
 * `auth.users`), voir `userDataPersisted()`.
 */
export function databaseConfigured(): boolean {
  if (runtimeEnv('PB_DISABLE_DATABASE') === '1') return false;
  return Boolean(runtimeEnv('NEXT_PUBLIC_SUPABASE_URL') && databaseSecretKey());
}

/** Caves, paniers, rapports : en base seulement si les comptes sont Supabase. */
export function userDataPersisted(): boolean {
  return databaseConfigured() && usesSupabaseAuth();
}

let cached: { url: string; key: string; client: SupabaseClient } | undefined;

/** Client serveur unique par instance (sans session utilisateur, sans cookies). */
export function supabaseAdmin(): SupabaseClient {
  const key = databaseSecretKey();
  if (!key) throw new Error('SUPABASE_SECRET_KEY manquante : persistance Supabase indisponible');
  const { url } = supabaseConfig();
  if (cached && cached.url === url && cached.key === key) return cached.client;
  const client = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: {
      fetch: (input, init) => fetch(input, { ...init, cache: 'no-store', signal: init?.signal ?? AbortSignal.timeout(15_000) }),
    },
  });
  cached = { url, key, client };
  return client;
}

/** Erreur PostgREST → exception lisible (le détail SQL reste dans les logs). */
export function assertDb<T>(result: { data: T; error: { message: string; code?: string } | null }, context: string): T {
  if (result.error) {
    console.error(`[database] ${context}:`, result.error.code ?? '', result.error.message);
    throw new Error(`Erreur base de données (${context})`);
  }
  return result.data;
}
