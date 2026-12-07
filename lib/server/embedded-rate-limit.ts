import { rateLimitKey } from '@/backend/src/common/client-key';
import { countInMemory, tooManyRequests } from '@/backend/src/common/shared-rate-limit';

// Like the current Nest store, this limiter is per process. The costly quotas
// (scan, AI query, login) are also counted in Supabase: limitShared (#211).
export function limitEmbeddedRequest(ip: string, path: string, now = Date.now()): void {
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
    const { hits, retryAfter } = countInMemory(client + '|' + scope, now);
    if (hits > limit) throw tooManyRequests(retryAfter);
  }
}
