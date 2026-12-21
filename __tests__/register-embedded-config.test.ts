// @vitest-environment node
import { randomBytes } from 'node:crypto';
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

function clearEmbeddedState() {
  const state = globalThis as { __pbEmbeddedBackend?: unknown; __pbRateLimits?: unknown };
  delete state.__pbEmbeddedBackend;
  delete state.__pbRateLimits;
}

// Reproduit un démarrage à froid Vercel sans état partagé entre scénarios.
beforeEach(() => {
  vi.resetModules();
  clearEmbeddedState();
  vi.stubEnv('EMBEDDED_BACKEND', '1');
  vi.stubEnv('BACKEND_ORIGIN', '');
  vi.stubEnv('BACKEND_INTERNAL_URL', '');
  vi.stubEnv('NODE_ENV', 'production');
  vi.stubEnv('ADMIN_EMAIL', '');
  vi.stubEnv('ADMIN_PASSWORD', '');
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  clearEmbeddedState();
});

const credentials = { name: 'Jean Test', email: 'compte@example.test', password: 'motdepasse123', adultDeclaration: true };
type Endpoint = 'register' | 'login' | 'health';
const endpoints: Endpoint[] = ['register', 'login', 'health'];

async function request(endpoint: Endpoint) {
  if (endpoint === 'health') {
    const { GET } = await import('@/app/api/embedded/[...path]/route');
    return GET(new NextRequest('http://localhost/api/embedded/health'), {
      params: Promise.resolve({ path: ['health'] }),
    });
  }
  const { POST } = endpoint === 'register'
    ? await import('@/app/api/auth/register/route')
    : await import('@/app/api/auth/login/route');
  return POST(new NextRequest(`http://localhost/api/auth/${endpoint}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'accept-language': 'fr' },
    body: JSON.stringify(credentials),
  }));
}

async function expectUnavailable(response: Response) {
  expect(response.status).toBe(503);
  const body = await response.json();
  expect(body).toEqual({
    statusCode: 503,
    code: 'service-indisponible',
    message: 'Le service est temporairement indisponible. Veuillez réessayer plus tard.',
  });
  expect(response.headers.get('set-cookie')).toBeNull();
  expect(console.error).toHaveBeenCalled();
}

describe.each(endpoints)('configuration embarquée en production : %s', (endpoint) => {
  it.each([
    ['absent', ''],
    ['trop court', 'secret-court'],
    ['de développement', 'prestige-bottles-dev-secret-change-me'],
  ])('renvoie 503 pour un secret %s', async (_label, secret) => {
    vi.stubEnv('AUTH_SECRET', secret);
    await expectUnavailable(await request(endpoint));
  });

  it('renvoie aussi 503 quand la construction des services échoue après leur import', async () => {
    vi.stubEnv('AUTH_SECRET', randomBytes(32).toString('hex'));
    vi.stubEnv('ADMIN_EMAIL', 'admin@example.test');
    // Email seul : UsersService rejette la configuration au constructeur.
    await expectUnavailable(await request(endpoint));
    expect(console.error).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ message: expect.stringContaining('Admin bootstrap requires') }),
    );
  });
});

it('permet inscription et connexion avec une session sécurisée quand la configuration est valide', async () => {
  vi.stubEnv('AUTH_SECRET', randomBytes(32).toString('hex'));
  const registered = await request('register');
  expect(registered.status).toBe(201);
  expect((await registered.json()).user.email).toBe(credentials.email);
  const cookie = registered.headers.get('set-cookie');
  expect(cookie).toMatch(/pb_session=.+HttpOnly/i);
  expect(cookie).toMatch(/Secure/i);
  expect(cookie).toMatch(/SameSite=lax/i);

  const loggedIn = await request('login');
  expect(loggedIn.status).toBe(200);
  expect((await loggedIn.json()).user.email).toBe(credentials.email);
  expect(loggedIn.headers.get('set-cookie')).toMatch(/pb_session=.+HttpOnly/i);
  expect((await request('health')).status).toBe(200);
  expect(console.error).not.toHaveBeenCalled();
});
