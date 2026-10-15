// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { GET as proxy } from '@/app/backend-api/[...path]/route';

/** #51 : le proxy vers un backend Nest distant ne relaie que les routes /api/*, jamais /metrics. */
beforeEach(() => {
  vi.stubEnv('EMBEDDED_BACKEND', '');
  vi.stubEnv('VERCEL', '');
  vi.stubEnv('BACKEND_INTERNAL_URL', 'http://127.0.0.1:9/api');
  vi.stubEnv('BACKEND_ORIGIN', 'http://127.0.0.1:9');
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ upstream: true })));
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe('/backend-api proxy', () => {
  it.each([['..', 'metrics'], ['.', '..', 'metrics'], ['api', '..', '..', 'metrics'], ['a\\b']])('refuses %j without calling the backend', async (...path) => {
    const response = await proxy(new NextRequest('http://localhost/backend-api/x'), { params: Promise.resolve({ path }) });
    expect(response.status).toBe(404);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('forwards ordinary API paths', async () => {
    const response = await proxy(new NextRequest('http://localhost/backend-api/health'), { params: Promise.resolve({ path: ['health'] }) });
    expect(response.status).toBe(200);
    expect(fetch).toHaveBeenCalledOnce();
  });
});
