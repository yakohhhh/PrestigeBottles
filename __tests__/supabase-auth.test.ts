// @vitest-environment node
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST as login } from '@/app/api/auth/login/route';
import { POST as register } from '@/app/api/auth/register/route';
import { POST as google } from '@/app/api/auth/google/route';
import { POST as logout } from '@/app/api/auth/logout/route';
import { GET as callback } from '@/app/api/auth/callback/route';
import { proxy } from '@/proxy';
import { verifySessionToken } from '@/lib/auth/session';
import { JwtAuthGuard } from '@/backend/src/auth/jwt-auth.guard';
import { JwtService } from '@nestjs/jwt';
import type { ExecutionContext } from '@nestjs/common';
import { usesSupabaseAuth, supabaseConfig } from '@/backend/src/auth/supabase-auth';

const supabaseUrl = 'https://auth.example.test';
const user = { id: 'b5f39536-891f-4eb6-8102-a8f68be3f7d0', aud: 'authenticated', role: 'authenticated', email: 'member@example.test',
  email_confirmed_at: '2026-01-01T00:00:00Z', app_metadata: { provider: 'email' }, user_metadata: { name: 'Membre', role: 'admin' }, created_at: '2026-01-01T00:00:00Z' };
const issuedAt = Math.floor(Date.now() / 1000);
function token(exp = issuedAt + 3600) {
  return [Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url'),
    Buffer.from(JSON.stringify({ sub: user.id, exp, iat: exp - 3600, aud: 'authenticated', iss: `${supabaseUrl}/auth/v1` })).toString('base64url'), 'testsignature'].join('.');
}
function session() { return { access_token: token(), refresh_token: 'refresh-new', token_type: 'bearer', expires_in: 3600, user }; }
const fetchMock = vi.fn();
const credentials = { email: user.email, password: 'strong-password-123' };
function request(path: string, body: unknown = credentials, cookie = '', origin = 'http://localhost:3000') {
  return new NextRequest(`http://localhost:3000${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', cookie, origin }, body: JSON.stringify(body) });
}
function cookieHeader(response: Awaited<ReturnType<typeof login>>) {
  return response.cookies.getAll().map(({ name, value }) => `${name}=${value}`).join('; ');
}

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', supabaseUrl);
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_test');
  (globalThis as { __pbRateLimits?: Map<string, unknown> }).__pbRateLimits?.clear();
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (input: string, init?: RequestInit) => {
    const url = new URL(String(input));
    if (url.pathname === '/auth/v1/settings') return Response.json({ external: { google: true } });
    if (url.pathname === '/auth/v1/signup') return Response.json(user);
    if (url.pathname === '/auth/v1/token') {
      if (url.searchParams.get('grant_type') === 'pkce' && !JSON.parse(String(init?.body)).code_verifier) {
        return Response.json({ msg: 'Missing verifier', code: 'bad_code_verifier' }, { status: 400 });
      }
      return Response.json(session());
    }
    if (url.pathname === '/auth/v1/user') {
      if (new Headers(init?.headers).get('authorization') !== `Bearer ${token()}`) return Response.json({ msg: 'Invalid JWT' }, { status: 401 });
      return Response.json(user);
    }
    if (url.pathname === '/auth/v1/logout') return new Response(null, { status: 204 });
    throw new Error(`Unexpected auth request: ${url.pathname}`);
  });
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe('Supabase authentication boundary', () => {
  it('waits for confirmation without setting an authenticated session or returning tokens', async () => {
    const response = await register(request('/api/auth/register', { ...credentials, name: 'Membre', callbackUrl: '/dashboard/cave' }));
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ requiresEmailConfirmation: true });
    expect(response.cookies.getAll().filter(c => /^pb_auth(?:\.\d+)?$/.test(c.name))).toHaveLength(0);
    const signup = fetchMock.mock.calls.find(([url]) => String(url).includes('/signup'))!;
    expect(new URL(String(signup[0])).searchParams.get('redirect_to')).toContain('/api/auth/callback?next=%2Fdashboard%2Fcave');
  });

  it('keeps tokens in secure HttpOnly cookies and only returns a public user', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    const response = await login(request('/api/auth/login'));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ user: { id: user.id, email: user.email, name: 'Membre', role: 'user' } });
    expect(response.cookies.getAll().filter(c => c.maxAge !== 0)).toEqual(expect.arrayContaining([expect.objectContaining({ httpOnly: true, secure: true, sameSite: 'lax', path: '/' })]));
    expect(response.headers.get('cache-control')).toContain('no-store');
  });

  it('rejects cross-site login before contacting Supabase', async () => {
    const response = await login(request('/api/auth/login', credentials, '', 'https://attacker.example'));
    expect(response.status).toBe(403);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('does not fall back to local auth on partial or invalid Supabase configuration', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', '');
    expect(usesSupabaseAuth()).toBe(true);
    expect(supabaseConfig).toThrow();
    expect((await login(request('/api/auth/login'))).status).toBe(503);
    expect(await verifySessionToken('legacy-jwt')).toBeNull();
  });

  it('does not trust user-editable role metadata or forged JWTs in web and Nest guards', async () => {
    expect(await verifySessionToken(token())).toMatchObject({ role: 'user' });
    expect(await verifySessionToken('forged')).toBeNull();
    const req = { headers: { authorization: `Bearer ${token()}` }, user: undefined };
    const context = { switchToHttp: () => ({ getRequest: () => req }) } as unknown as ExecutionContext;
    const guard = new JwtAuthGuard(new JwtService());
    expect(await guard.canActivate(context)).toBe(true);
    expect(req.user).toMatchObject({ role: 'user', id: user.id });
    req.headers.authorization = 'Bearer forged';
    await expect(guard.canActivate(context)).rejects.toThrow('Token invalide');
  });

  it('redirects anonymous requests and denies admin pages to an ordinary member', async () => {
    const anonymous = await proxy(new NextRequest('http://localhost:3000/dashboard/cave'));
    expect(anonymous.headers.get('location')).toBe('http://localhost:3000/login?redirect=%2Fdashboard%2Fcave');
    const signedIn = await login(request('/api/auth/login'));
    const denied = await proxy(new NextRequest('http://localhost:3000/admin', { headers: { cookie: cookieHeader(signedIn) } }));
    expect(denied.headers.get('location')).toBe('http://localhost:3000/dashboard');
    expect(denied.headers.get('content-security-policy')).toContain('nonce-');
  });

  it('rotates expired sessions and forwards the new cookies to both the route and browser', async () => {
    const stale = { ...session(), access_token: token(10), expires_at: 10 };
    const cookie = 'pb_auth=base64-' + Buffer.from(JSON.stringify(stale)).toString('base64url');
    const response = await proxy(new NextRequest('http://localhost:3000/api/auth/session', { headers: { cookie } }));
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('grant_type=refresh_token'))).toBe(true);
    expect(response.cookies.getAll().some(c => c.name.startsWith('pb_auth') && c.httpOnly)).toBe(true);
    expect(response.headers.get('x-middleware-request-cookie')).toContain('pb_auth=');
    expect(response.headers.get('x-middleware-request-cookie')).not.toBe(cookie);
    expect(response.headers.get('content-security-policy')).toContain("default-src 'none'");
    expect(response.headers.get('cache-control')).toContain('no-store');
  });

  it('starts Google using PKCE, sanitizes the destination, and persists the callback session', async () => {
    const response = await google(request('/api/auth/google', { callbackUrl: 'https://attacker.example' }));
    expect(response.status).toBe(200);
    const url = new URL((await response.json()).url);
    expect(url.origin).toBe(supabaseUrl);
    expect(url.searchParams.get('code_challenge_method')).toBe('s256');
    expect(url.searchParams.get('code_challenge')).toBeTruthy();
    expect(url.searchParams.get('redirect_to')).toBe('http://localhost:3000/api/auth/callback?next=%2Fdashboard');
    const completed = await callback(new NextRequest('http://localhost:3000/api/auth/callback?code=valid&next=//attacker.example', { headers: { cookie: cookieHeader(response) } }));
    expect(completed.headers.get('location')).toBe('http://localhost:3000/dashboard');
    expect(completed.cookies.getAll().some(c => /^pb_auth(?:\.\d+)?$/.test(c.name) && c.httpOnly)).toBe(true);
  });

  it('rejects a callback in a different browser and never echoes provider secrets', async () => {
    const response = await callback(new NextRequest('http://localhost:3000/api/auth/callback?code=stolen&error_description=private-detail'));
    expect(response.headers.get('location')).toContain('/login?error=confirmation_failed');
    expect(response.headers.get('location')).not.toMatch(/stolen|private-detail/);
    expect(response.cookies.getAll().filter(c => /^pb_auth(?:\.\d+)?$/.test(c.name) && c.maxAge !== 0)).toHaveLength(0);
  });

  it('revokes only the current session and expires its cookies on logout', async () => {
    const signedIn = await login(request('/api/auth/login'));
    const response = await logout(request('/api/auth/logout', {}, cookieHeader(signedIn)));
    expect(response.status).toBe(200);
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/logout?scope=local'))).toBe(true);
    expect(response.cookies.getAll()).toEqual(expect.arrayContaining([expect.objectContaining({ name: 'pb_auth', maxAge: 0 })]));
  });
});
