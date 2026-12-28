// @vitest-environment node
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST as login } from '@/app/api/auth/login/route';
import { POST as logout } from '@/app/api/auth/logout/route';
import { POST as register } from '@/app/api/auth/register/route';

const credentials = { email: 'member@example.test', password: 'strong-password-123' };

function request(path: string, headers: Record<string, string> = {}, body: unknown = credentials) {
  return new NextRequest(`http://localhost:3000${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  for (const name of ['NEXT_PUBLIC_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'VERCEL', 'EMBEDDED_BACKEND', 'BACKEND_INTERNAL_URL', 'BACKEND_ORIGIN']) {
    vi.stubEnv(name, '');
  }
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe('mode démo : origine de la déconnexion (#267)', () => {
  it.each([
    ['autre site', { origin: 'https://attacker.example', host: 'localhost:3000' }],
    ['origine opaque', { origin: 'null', host: 'localhost:3000' }],
    ['autre port', { origin: 'http://127.0.0.1:4000', host: '127.0.0.1:3000' }],
    ['autre protocole', { origin: 'https://127.0.0.1:3000', host: '127.0.0.1:3000' }],
    ['navigation intersite sans Origin', { 'sec-fetch-site': 'cross-site', host: 'localhost:3000' }],
  ])('refuse la demande sans toucher à la session : %s', async (_label, headers) => {
    const response = await logout(request('/api/auth/logout', headers as Record<string, string>));
    expect(response.status).toBe(403);
    expect(response.cookies.getAll()).toEqual([]);
  });

  // En auto-hébergement, Next construit nextUrl avec localhost quel que soit l'hôte demandé.
  it.each([
    ['localhost', { origin: 'http://localhost:3000', host: 'localhost:3000' }],
    ['127.0.0.1', { origin: 'http://127.0.0.1:3000', host: '127.0.0.1:3000' }],
    ['adresse du réseau local', { origin: 'http://192.168.1.20:3000', host: '192.168.1.20:3000' }],
    ['client sans Origin', {}],
  ])('ferme la session depuis le site lui-même : %s', async (_label, headers) => {
    const response = await logout(request('/api/auth/logout', headers as Record<string, string>));
    expect(response.status).toBe(200);
    expect(response.cookies.get('pb_session')).toMatchObject({ value: '', maxAge: 0 });
  });
});

describe('mode démo : serveur Nest arrêté (#267)', () => {
  it.each([
    ['connexion', login, '/api/auth/login', credentials],
    ['inscription', register, '/api/auth/register', { ...credentials, name: 'Membre', adultDeclaration: true }],
  ])('répond 503 avec un message et sans session : %s', async (_label, route, path, body) => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('fetch failed')));
    const response = await route(request(path, { 'accept-language': 'fr' }, body));
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ code: 'service-indisponible', message: expect.stringMatching(/temporairement indisponible/) });
    expect(response.cookies.getAll()).toEqual([]);
  });
});

describe('mode démo embarqué : quota de connexion partagé (#211)', () => {
  it('la connexion du formulaire passe par le compteur partagé par IP', async () => {
    vi.stubEnv('EMBEDDED_BACKEND', '1');
    const buckets = () => [...((globalThis as { __pbRateLimits?: Map<string, unknown> }).__pbRateLimits?.keys() ?? [])];
    (globalThis as { __pbRateLimits?: Map<string, unknown> }).__pbRateLimits?.clear();
    await login(request('/api/auth/login'));
    expect(buckets().some((key) => key.startsWith('shared|auth/login|'))).toBe(true);
  });
});
