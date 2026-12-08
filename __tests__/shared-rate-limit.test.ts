// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { SignJWT } from 'jose';
import type { SupabaseClient } from '@supabase/supabase-js';
import { GET as handle } from '@/app/api/embedded/[...path]/route';
import { limitShared, SHARED_LIMITS } from '@/backend/src/common/shared-rate-limit';

const clearMemory = () => (globalThis as { __pbRateLimits?: Map<string, unknown> }).__pbRateLimits?.clear();

/** Base partagée simulée : même calcul que `hit_rate_limit` (supabase/migrations/20261207000200). */
function fakeDatabase() {
  const rows = new Map<string, { hits: number; expires: number }>();
  const client = (): SupabaseClient => ({
    rpc: async (_name: string, { p_key, p_window_seconds }: { p_key: string; p_window_seconds: number }) => {
      const now = Date.now();
      const row = rows.get(p_key);
      const next = !row || row.expires <= now ? { hits: 1, expires: now + p_window_seconds * 1000 } : { ...row, hits: row.hits + 1 };
      rows.set(p_key, next);
      return { data: [{ hit_count: next.hits, retry_after_seconds: Math.ceil((next.expires - now) / 1000) }], error: null };
    },
  }) as unknown as SupabaseClient;
  return { rows, client };
}

async function status(call: Promise<void>): Promise<number> {
  try { await call; return 200; } catch (error) { return (error as { getStatus(): number }).getStatus(); }
}

beforeEach(clearMemory);
afterEach(() => vi.unstubAllEnvs());

describe('limites partagées entre instances (#211)', () => {
  it('le 11e scan dans la minute répond 429, réparti sur deux instances', async () => {
    const db = fakeDatabase();
    const statuses: number[] = [];
    for (let i = 0; i < 11; i++) {
      // Changement d'instance (ou démarrage à froid) à chaque appel : mémoire vide, seule la base compte.
      clearMemory();
      statuses.push(await status(limitShared('ocr/scan', 'user-a', db.client)));
    }
    expect(SHARED_LIMITS['ocr/scan']).toBe(10);
    expect(statuses).toEqual([...Array(10).fill(200), 429]);
    // Un autre utilisateur garde son quota.
    expect(await status(limitShared('ocr/scan', 'user-b', db.client))).toBe(200);
  });

  it('indique Retry-After et ne stocke ni identifiant ni IP en clair', async () => {
    const db = fakeDatabase();
    for (let i = 0; i < SHARED_LIMITS['auth/login']; i++) await limitShared('auth/login', '203.0.113.7', db.client);
    const error = await limitShared('auth/login', '203.0.113.7', db.client).catch((e: { getResponse(): { retryAfter: number } }) => e);
    expect((error as { getResponse(): { retryAfter: number } }).getResponse().retryAfter).toBeGreaterThan(0);
    expect([...db.rows.keys()].join()).not.toContain('203.0.113.7');
  });

  it('se replie en mémoire si le client de base ne peut même pas être créé', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const refused = () => { throw new Error('clé secrète refusée'); };
    const statuses: number[] = [];
    for (let i = 0; i < 11; i++) statuses.push(await status(limitShared('ocr/scan', 'user-d', refused)));
    expect(statuses).toEqual([...Array(10).fill(200), 429]);
  });

  it('se replie en mémoire si la base ne répond pas', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const broken = () => ({ rpc: async () => ({ data: null, error: { message: 'relation absente', code: '42P01' } }) }) as unknown as SupabaseClient;
    const statuses: number[] = [];
    for (let i = 0; i < 11; i++) statuses.push(await status(limitShared('ocr/scan', 'user-c', broken)));
    expect(statuses).toEqual([...Array(10).fill(200), 429]);
  });

  it('le backend embarqué refuse le 11e scan avant de lire l’image', async () => {
    vi.stubEnv('EMBEDDED_BACKEND', '1');
    vi.stubEnv('BACKEND_ORIGIN', '');
    vi.stubEnv('BACKEND_INTERNAL_URL', '');
    const token = await new SignJWT({ email: 'quota@example.test', name: 'quota', role: 'user' }).setSubject('quota-scan').setIssuedAt()
      .setExpirationTime('1h').setProtectedHeader({ alg: 'HS256' }).sign(new TextEncoder().encode(process.env.AUTH_SECRET || 'prestige-bottles-dev-secret-change-me'));
    const scan = () => handle(new NextRequest('http://localhost/api/embedded/ocr/scan', {
      method: 'POST', headers: { authorization: 'Bearer ' + token }, body: new FormData(),
    }), { params: Promise.resolve({ path: ['ocr', 'scan'] }) });
    const statuses: number[] = [];
    for (let i = 0; i < 11; i++) statuses.push((await scan()).status);
    // Sans image : 400 tant que le quota tient, puis 429 avant toute lecture.
    expect(statuses).toEqual([...Array(10).fill(400), 429]);
  });
});
