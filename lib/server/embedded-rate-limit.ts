import { HttpException } from '@nestjs/common';
import { rateLimitKey } from '@/backend/src/common/client-key';

// Like the current Nest store, this limiter is per process.
// Distributed deployments require shared persistence (docs/deployment.md).
type Buckets = Map<string, { count: number; expires: number }>;
const holder = globalThis as typeof globalThis & { __pbRateLimits?: Buckets };
const buckets = holder.__pbRateLimits ??= new Map();
/** Au-delà, les fenêtres les plus anciennes sont oubliées plutôt que de refuser tout le monde. */
export const MAX_BUCKETS = 10000;
/** Durée d'une fenêtre de comptage (ms) ; les fenêtres échues sont purgées à chaque requête. */
export const RATE_LIMIT_WINDOW_MS = 60_000;

export function limitEmbeddedRequest(ip: string, path: string, now = Date.now()): void {
  for (const [key, bucket] of buckets) if (bucket.expires <= now) buckets.delete(key);
  const limits: [string, number][] = [['all', 100]];
  if (path === 'auth/login') limits.push([path, 5]);
  if (path === 'auth/register') limits.push([path, 3]);
  if (path === 'auth/change-password') limits.push([path, 5]);
  if (path === 'auth/forgot-password') limits.push([path, 3]);
  if (path === 'auth/reset-password') limits.push([path, 5]);
  if (path === 'account/export' || path === 'account/delete') limits.push([path, 5]);
  // Fiche grapeminds : quota mensuel partagé, même limite que le @Throttle Nest.
  if (path === 'market/wine-profile') limits.push([path, 10]);
  // IPv6 regroupées par /64 : changer d'adresse dans son préfixe ne contourne pas la limite.
  const client = rateLimitKey(ip);
  for (const [scope, limit] of limits) {
    const key = client + '|' + scope;
    let bucket = buckets.get(key);
    if (!bucket) {
      // Table pleine (trafic très dispersé) : on évince la fenêtre la plus ancienne
      // (ordre d'insertion de la Map) au lieu de renvoyer 429 à tous les nouveaux clients.
      while (buckets.size >= MAX_BUCKETS) {
        const oldest = buckets.keys().next().value;
        if (oldest === undefined) break;
        buckets.delete(oldest);
      }
      bucket = { count: 0, expires: now + RATE_LIMIT_WINDOW_MS };
      buckets.set(key, bucket);
    }
    if (++bucket.count > limit) throw new HttpException({ statusCode: 429, message: 'Trop de requêtes', retryAfter: Math.ceil((bucket.expires - now) / 1000) }, 429);
  }
}
