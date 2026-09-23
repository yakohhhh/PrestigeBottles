import { HttpException } from '@nestjs/common';

// Like the current Nest store, this limiter is per process.
// Distributed deployments require shared persistence (docs/deployment.md).
type Buckets = Map<string, { count: number; expires: number }>;
const holder = globalThis as typeof globalThis & { __pbRateLimits?: Buckets };
const buckets = holder.__pbRateLimits ??= new Map();
export function limitEmbeddedRequest(ip: string, path: string, now = Date.now()): void {
  for (const [key, bucket] of buckets) if (bucket.expires <= now) buckets.delete(key);
  const limits: [string, number][] = [['all', 100]];
  if (path === 'auth/login') limits.push([path, 5]);
  if (path === 'auth/register') limits.push([path, 3]);
  if (path === 'auth/change-password') limits.push([path, 5]);
  for (const [scope, limit] of limits) {
    const key = ip + '|' + scope;
    let bucket = buckets.get(key);
    if (!bucket) {
      if (buckets.size >= 10000) throw new HttpException({ statusCode: 429, message: 'Trop de requêtes', retryAfter: 60 }, 429);
      bucket = { count: 0, expires: now + 60000 };
      buckets.set(key, bucket);
    }
    if (++bucket.count > limit) throw new HttpException({ statusCode: 429, message: 'Trop de requêtes', retryAfter: Math.ceil((bucket.expires - now) / 1000) }, 429);
  }
}
