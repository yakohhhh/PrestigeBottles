import { createHmac } from 'node:crypto';
import { apiError } from './api-errors';
import { HttpException } from '@nestjs/common';
import type { SupabaseClient } from '@supabase/supabase-js';
import { databaseConfigured, databaseSecretKey, supabaseAdmin } from '../database/supabase-admin';

/**
 * Quotas comptés en base (`hit_rate_limit`, #211), identiques en mode embarqué
 * et NestJS : ils tiennent entre instances et après un démarrage à froid.
 * Fenêtre d'une minute.
 */
export const SHARED_LIMITS = {
  /** Par utilisateur : un scan lance jusqu'à 6 passes Tesseract (plan Hobby : 4 h de CPU par mois). */
  'ocr/scan': 10,
  /** Par utilisateur. */
  'ai/query': 30,
  /** Par IP (IPv6 regroupées par /64), connexion sans Supabase Auth comprise. */
  'auth/login': 5,
} as const;
export type SharedScope = keyof typeof SHARED_LIMITS;

/** Durée d'une fenêtre de comptage, en mémoire comme en base (s). */
export const WINDOW_SECONDS = 60;

type Buckets = Map<string, { count: number; expires: number }>;
const holder = globalThis as typeof globalThis & { __pbRateLimits?: Buckets };
const buckets = holder.__pbRateLimits ??= new Map();
/** Au-delà, les fenêtres les plus anciennes sont oubliées plutôt que de refuser tout le monde. */
export const MAX_BUCKETS = 10000;

/** Compteur en mémoire, propre au processus : limiteur embarqué et repli sans base. */
export function countInMemory(key: string, now = Date.now()): { hits: number; retryAfter: number } {
  for (const [k, bucket] of buckets) if (bucket.expires <= now) buckets.delete(k);
  let bucket = buckets.get(key);
  if (!bucket) {
    // Table pleine (trafic très dispersé) : on évince la fenêtre la plus ancienne
    // (ordre d'insertion de la Map) au lieu de renvoyer 429 à tous les nouveaux clients.
    while (buckets.size >= MAX_BUCKETS) {
      const oldest = buckets.keys().next().value;
      if (oldest === undefined) break;
      buckets.delete(oldest);
    }
    bucket = { count: 0, expires: now + WINDOW_SECONDS * 1000 };
    buckets.set(key, bucket);
  }
  return { hits: ++bucket.count, retryAfter: Math.ceil((bucket.expires - now) / 1000) };
}

export function tooManyRequests(retryAfter: number): HttpException {
  return apiError('trop-de-requetes', {}, { retryAfter });
}

/** Au-delà, le compteur partagé est jugé indisponible : repli en mémoire plutôt que d'attendre le délai du client (15 s). */
const DATABASE_TIMEOUT_MS = 1500;

async function countInDatabase(db: SupabaseClient, key: string): Promise<{ hits: number; retryAfter: number } | null> {
  const call = db.rpc('hit_rate_limit', { p_key: key, p_window_seconds: WINDOW_SECONDS });
  const bounded = typeof (call as { abortSignal?: unknown }).abortSignal === 'function' ? call.abortSignal(AbortSignal.timeout(DATABASE_TIMEOUT_MS)) : call;
  const { data, error } = await bounded;
  const row = (data as { hit_count: number; retry_after_seconds: number }[] | null)?.[0];
  if (error || !row) {
    console.error('[rate-limit] compteur partagé indisponible, repli en mémoire :', error?.code ?? '', error?.message ?? 'réponse vide');
    return null;
  }
  return { hits: row.hit_count, retryAfter: row.retry_after_seconds };
}

/**
 * Compte un appel de `subject` (identifiant utilisateur ou `rateLimitKey(ip)`)
 * et lève 429 au-delà de la limite. Sans base ou si elle ne répond pas, le
 * compte se fait en mémoire, par instance, comme avant #211.
 */
export async function limitShared(
  scope: SharedScope,
  subject: string,
  db: (() => SupabaseClient) | null = databaseConfigured() ? supabaseAdmin : null,
): Promise<void> {
  const raw = `${scope}|${subject}`;
  // Empreinte HMAC : ni IP ni identifiant en clair dans la table.
  const shared = db
    ? await Promise.resolve()
        // db() dans la chaîne protégée : une configuration refusée par supabaseAdmin() replie aussi en mémoire.
        .then(() => countInDatabase(db(), createHmac('sha256', databaseSecretKey() ?? '').update(raw).digest('base64url')))
        .catch((error: unknown) => {
        console.error('[rate-limit] compteur partagé en erreur, repli en mémoire :', error);
        return null;
      })
    : null;
  const { hits, retryAfter } = shared ?? countInMemory(`shared|${raw}`);
  if (hits > SHARED_LIMITS[scope]) throw tooManyRequests(retryAfter);
}
