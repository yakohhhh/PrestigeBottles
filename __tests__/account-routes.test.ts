// @vitest-environment node
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST as deleteAccount } from '@/app/api/auth/delete-account/route';
import { POST as login } from '@/app/api/auth/login/route';
import { POST as register } from '@/app/api/auth/register/route';
import { GET as embedded } from '@/app/api/embedded/[...path]/route';

const { getSessionToken } = vi.hoisted(() => ({ getSessionToken: vi.fn() }));
vi.mock('@/lib/auth/server', async (original) => ({ ...(await original<object>()), getSessionToken }));

const password = 'strong-password-123';

function post(path: string, body: unknown, cookie = '') {
  return new NextRequest(`http://localhost:3000${path}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', cookie }, body: JSON.stringify(body),
  });
}

function api(path: string, token?: string, init: { method?: string; body?: string } = {}) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) };
  return embedded(new NextRequest(`http://localhost:3000/api/embedded/${path}`, { ...init, headers }), {
    params: Promise.resolve({ path: path.split('/') }),
  });
}

async function newSession(email: string): Promise<string> {
  const response = await register(post('/api/auth/register', { email, password, name: 'Membre', adultDeclaration: true }));
  expect(response.status).toBe(201);
  return response.cookies.get('pb_session')!.value;
}

beforeEach(() => {
  for (const name of ['NEXT_PUBLIC_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'SUPABASE_SECRET_KEY', 'BACKEND_INTERNAL_URL', 'BACKEND_ORIGIN', 'VERCEL']) vi.stubEnv(name, '');
  vi.stubEnv('EMBEDDED_BACKEND', '1');
  (globalThis as { __pbRateLimits?: Map<string, unknown> }).__pbRateLimits?.clear();
  getSessionToken.mockReset();
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('export et suppression du compte, mode embarqué (#262)', () => {
  it('exige une session', async () => {
    expect((await api('account/export')).status).toBe(401);
    expect((await api('account/delete', undefined, { method: 'POST', body: JSON.stringify({ password }) })).status).toBe(401);
    getSessionToken.mockResolvedValue(null);
    expect((await deleteAccount(post('/api/auth/delete-account', { password }))).status).toBe(401);
  });

  it("refuse une suppression demandée depuis un autre site, avant tout contrôle du mot de passe", async () => {
    getSessionToken.mockResolvedValue('jeton');
    const crossSite = new NextRequest('http://localhost:3000/api/auth/delete-account', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', origin: 'https://attaquant.example', 'sec-fetch-site': 'cross-site' },
      body: JSON.stringify({ password }),
    });
    const refused = await deleteAccount(crossSite);
    expect(refused.status).toBe(403);
    expect(refused.headers.get('set-cookie') ?? '').not.toContain('pb_session=;');
  });

  it('exporte le compte, refuse un mauvais mot de passe, puis supprime et ferme la session', async () => {
    vi.spyOn(console, 'info').mockImplementation(() => undefined);
    const email = 'depart@example.test';
    const token = await newSession(email);
    getSessionToken.mockResolvedValue(token);

    const exported = await api('account/export', token);
    expect(exported.status).toBe(200);
    expect(exported.headers.get('cache-control')).toContain('no-store');
    expect(await exported.json()).toMatchObject({ compte: { email }, bouteilles: [], rapports: [] });

    for (const [body, status] of [[{}, 400], [{ password: 'mauvais' }, 401]] as const) {
      const refused = await deleteAccount(post('/api/auth/delete-account', body));
      expect(refused.status).toBe(status);
      // Compte conservé : la session doit l'être aussi.
      expect(refused.cookies.getAll()).toEqual([]);
    }
    expect((await api('account/export', token)).status).toBe(200);

    const deleted = await deleteAccount(post('/api/auth/delete-account', { password }, `pb_session=${token}; pb_auth.0=a; pb_auth.1=b; autre=c`));
    expect(deleted.status).toBe(200);
    const cleared = deleted.cookies.getAll();
    expect(cleared.map(({ name }) => name).sort()).toEqual(['pb_auth.0', 'pb_auth.1', 'pb_session']);
    for (const cookie of cleared) expect(cookie.value).toBe('');

    expect((await login(post('/api/auth/login', { email, password }))).status).toBe(401);
    expect((await api('account/export', token)).status).toBe(404);
  });

  it('limite les essais de mot de passe à 5 par minute, quelle que soit la route', async () => {
    const token = await newSession('limite@example.test');
    getSessionToken.mockResolvedValue(token);
    for (let i = 0; i < 3; i++) expect((await deleteAccount(post('/api/auth/delete-account', { password: 'mauvais' }))).status).toBe(401);
    for (let i = 0; i < 2; i++) {
      expect((await api('account/delete', token, { method: 'POST', body: JSON.stringify({ password: 'mauvais' }) })).status).toBe(401);
    }
    const limited = await deleteAccount(post('/api/auth/delete-account', { password }));
    expect(limited.status).toBe(429);
    expect(limited.headers.get('retry-after')).toBeTruthy();
  });
});

describe('suppression du compte, backend Nest distant (#262)', () => {
  it('transmet le jeton et le mot de passe, et garde la session si Nest refuse', async () => {
    vi.stubEnv('EMBEDDED_BACKEND', '');
    getSessionToken.mockResolvedValue('jeton');
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ message: 'Indisponible' }, { status: 503 }));
    vi.stubGlobal('fetch', fetchMock);
    const response = await deleteAccount(post('/api/auth/delete-account', { password }, 'pb_session=jeton'));
    expect(response.status).toBe(503);
    expect(response.cookies.getAll()).toEqual([]);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('http://127.0.0.1:3001/api/account/delete');
    expect(init).toMatchObject({ method: 'POST', body: JSON.stringify({ password }) });
    expect(init.headers.Authorization).toBe('Bearer jeton');
  });
});
