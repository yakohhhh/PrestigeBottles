// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { GET as embedded } from '@/app/api/embedded/[...path]/route';
import { POST as login } from '@/app/api/auth/login/route';
import { limitEmbeddedRequest } from '@/lib/server/embedded-rate-limit';

/** #63 : la limite de connexion est vérifiable de bout en bout (429 + Retry-After). */
beforeEach(() => {
  vi.stubEnv('EMBEDDED_BACKEND', '1');
  vi.stubEnv('BACKEND_ORIGIN', '');
  vi.stubEnv('BACKEND_INTERNAL_URL', '');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', '');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', '');
  vi.stubEnv('VERCEL', '1');
  (globalThis as { __pbRateLimits?: Map<string, unknown> }).__pbRateLimits?.clear();
});
afterEach(() => vi.unstubAllEnvs());

const credentials = (email: string) => JSON.stringify({ email, password: 'mauvais-mot-de-passe' });

function embeddedLogin(ip: string, email: string) {
  return embedded(new NextRequest('http://localhost/api/embedded/auth/login', {
    method: 'POST', headers: { 'content-type': 'application/json', 'x-real-ip': ip }, body: credentials(email),
  }), { params: Promise.resolve({ path: ['auth', 'login'] }) });
}

function webLogin(ip: string, email: string) {
  return login(new NextRequest('http://localhost/api/auth/login', {
    method: 'POST', headers: { 'content-type': 'application/json', 'x-real-ip': ip, origin: 'http://localhost' }, body: credentials(email),
  }));
}

describe('limitation des connexions par HTTP', () => {
  it.each([['/backend-api/auth/login', embeddedLogin], ['/api/auth/login', webLogin]])('%s répond 429 avec Retry-After après 5 essais', async (_route, attempt) => {
    const statuses: number[] = [];
    let limited: Response | undefined;
    for (let i = 0; i < 6; i++) {
      const response = await attempt('203.0.113.50', `inconnu${i}@example.test`);
      statuses.push(response.status);
      if (response.status === 429) limited = response;
    }
    expect(statuses.slice(0, 5)).toEqual([401, 401, 401, 401, 401]);
    expect(limited?.status).toBe(429);
    expect(Number(limited?.headers.get('retry-after'))).toBeGreaterThan(0);
    // Une autre IP n'est pas affectée.
    expect((await attempt('203.0.113.51', 'inconnu@example.test')).status).toBe(401);
  });

  it('verrouille le compte visé même quand la limite par minute est respectée', async () => {
    for (let i = 0; i < 5; i++) {
      (globalThis as { __pbRateLimits?: Map<string, unknown> }).__pbRateLimits?.clear();
      expect((await embeddedLogin('203.0.113.60', 'demo@prestigebottles.fr')).status).toBe(401);
    }
    (globalThis as { __pbRateLimits?: Map<string, unknown> }).__pbRateLimits?.clear();
    const locked = await embeddedLogin('203.0.113.60', 'demo@prestigebottles.fr');
    expect(locked.status).toBe(429);
    expect(Number(locked.headers.get('retry-after'))).toBeGreaterThan(60);
  });

  it('ne refuse pas les nouveaux clients quand la table de limitation est pleine', () => {
    const now = 1_000_000;
    const buckets = (globalThis as { __pbRateLimits?: Map<string, { count: number; expires: number }> }).__pbRateLimits!;
    for (let i = 0; i < 10_000; i++) buckets.set(`10.0.${i >> 8}.${i & 255}|all`, { count: 1, expires: now + 60_000 });
    expect(() => limitEmbeddedRequest('192.0.2.99', 'products', now)).not.toThrow();
    expect(buckets.size).toBeLessThanOrEqual(10_000);
    expect(buckets.has('192.0.2.99|all')).toBe(true);
  });
});
