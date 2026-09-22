// @vitest-environment node
import { randomBytes } from 'node:crypto';
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Reproduit le déploiement Vercel : backend embarqué, build de production.
beforeEach(() => {
  vi.resetModules();
  delete (globalThis as { __pbEmbeddedBackend?: unknown }).__pbEmbeddedBackend;
  vi.stubEnv('EMBEDDED_BACKEND', '1');
  vi.stubEnv('BACKEND_ORIGIN', '');
  vi.stubEnv('BACKEND_INTERNAL_URL', '');
  vi.stubEnv('NODE_ENV', 'production');
  vi.stubEnv('ADMIN_EMAIL', '');
  vi.stubEnv('ADMIN_PASSWORD', '');
});
afterEach(() => {
  vi.unstubAllEnvs();
  delete (globalThis as { __pbEmbeddedBackend?: unknown }).__pbEmbeddedBackend;
});

async function register(email: string) {
  const { POST } = await import('@/app/api/auth/register/route');
  return POST(new NextRequest('http://localhost/api/auth/register', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-real-ip': '203.0.113.7' },
    body: JSON.stringify({ name: 'Jean Test', email, password: 'motdepasse123' }),
  }));
}

describe('inscription en backend embarqué (production)', () => {
  it('explique la configuration manquante au lieu de renvoyer « Internal server error »', async () => {
    vi.stubEnv('AUTH_SECRET', '');
    const response = await register('sans-secret@example.test');
    const body = await response.json();

    expect(response.status).toBe(503);
    expect(body.message).toMatch(/AUTH_SECRET/);
    expect(body.message).not.toBe('Internal server error');
  });

  it('crée le compte et ouvre la session quand AUTH_SECRET est configuré', async () => {
    vi.stubEnv('AUTH_SECRET', randomBytes(32).toString('hex'));
    const response = await register('avec-secret@example.test');

    expect(response.status).toBe(201);
    expect((await response.json()).user.email).toBe('avec-secret@example.test');
    expect(response.headers.get('set-cookie')).toMatch(/pb_session=.+HttpOnly/i);
  });
});
