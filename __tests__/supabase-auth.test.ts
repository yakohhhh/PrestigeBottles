// @vitest-environment node
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST as login } from '@/app/api/auth/login/route';
import { POST as register } from '@/app/api/auth/register/route';
import { POST as google } from '@/app/api/auth/google/route';
import { POST as logout } from '@/app/api/auth/logout/route';
import { GET as callback } from '@/app/api/auth/callback/route';
import { POST as forgotPassword } from '@/app/api/auth/forgot-password/route';
import { POST as resetPassword } from '@/app/api/auth/reset-password/route';
import { isRecentRecoverySession, RECOVERY_SESSION_MAX_AGE_MS } from '@/lib/supabase/auth-routes';
import { SUPABASE_FETCH_TIMEOUT_MS } from '@/lib/supabase/server';
import { GET as embedded } from '@/app/api/embedded/[...path]/route';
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
/**
 * Jeton d'une session ouverte par un lien de réinitialisation (amr « recovery »).
 * Un jeton rafraîchi garde l'horodatage de récupération d'origine : `recoveredAt`
 * peut donc précéder largement son émission.
 */
function recoveryToken(recoveredAt = issuedAt) {
  return [Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url'),
    Buffer.from(JSON.stringify({ sub: user.id, exp: issuedAt + 3600, iat: issuedAt, aud: 'authenticated', iss: `${supabaseUrl}/auth/v1`,
      amr: [{ method: 'recovery', timestamp: recoveredAt }] })).toString('base64url'), 'testsignature'].join('.');
}
const staleRecoveryToken = () => recoveryToken(issuedAt - 3600);
function sessionCookie(accessToken: string) {
  const stored = { ...session(), access_token: accessToken, expires_at: issuedAt + 3600 };
  return 'pb_auth=base64-' + Buffer.from(JSON.stringify(stored)).toString('base64url');
}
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
  (globalThis as { __pbResetRequests?: Map<string, unknown> }).__pbResetRequests?.clear();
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
      const authorization = new Headers(init?.headers).get('authorization');
      if (![token(), recoveryToken(), staleRecoveryToken()].some((valid) => authorization === `Bearer ${valid}`)) return Response.json({ msg: 'Invalid JWT' }, { status: 401 });
      return Response.json(user);
    }
    if (url.pathname === '/auth/v1/recover') return Response.json({});
    if (url.pathname === '/auth/v1/logout') return new Response(null, { status: 204 });
    throw new Error(`Unexpected auth request: ${url.pathname}`);
  });
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe('Supabase authentication boundary', () => {
  it('waits for confirmation without setting an authenticated session or returning tokens', async () => {
    const response = await register(request('/api/auth/register', { ...credentials, name: 'Membre', adultDeclaration: true, callbackUrl: '/dashboard/cave' }));
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ requiresEmailConfirmation: true });
    expect(response.cookies.getAll().filter(c => /^pb_auth(?:\.\d+)?$/.test(c.name))).toHaveLength(0);
    const signup = fetchMock.mock.calls.find(([url]) => String(url).includes('/signup'))!;
    expect(new URL(String(signup[0])).searchParams.get('redirect_to')).toContain('/api/auth/callback?next=%2Fdashboard%2Fcave');
    // #206 : déclaration horodatée dans les métadonnées, sans date de naissance.
    const metadata = JSON.parse(String(signup[1]?.body)).data;
    expect(Date.parse(metadata.adultDeclaredAt)).not.toBeNaN();
    expect(metadata.marketingConsentAt).toBeNull();
  });

  it('refuses registration without the majority declaration (#206)', async () => {
    const response = await register(request('/api/auth/register', { ...credentials, name: 'Membre' }));
    expect(response.status).toBe(400);
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/signup'))).toBe(false);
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

  it('counts the web login form in the shared per-IP login quota (#211)', async () => {
    const buckets = () => [...((globalThis as { __pbRateLimits?: Map<string, unknown> }).__pbRateLimits?.keys() ?? [])];
    expect(buckets().some((key) => key.startsWith('shared|auth/login|'))).toBe(false);
    await login(request('/api/auth/login'));
    expect(buckets().some((key) => key.startsWith('shared|auth/login|'))).toBe(true);
  });

  it('locks the account for this IP after repeated wrong passwords, as in local mode', async () => {
    fetchMock.mockImplementation(async (input: string) => {
      if (new URL(String(input)).pathname === '/auth/v1/token') {
        return Response.json({ code: 'invalid_credentials', error_code: 'invalid_credentials', msg: 'Invalid login credentials' },
          { status: 400, headers: { 'X-Supabase-Api-Version': '2024-01-01' } });
      }
      throw new Error(`Unexpected auth request: ${input}`);
    });
    const attempt = () => {
      // Fenêtre de la limite par minute écoulée ; le verrou (15 min) doit tenir seul.
      (globalThis as { __pbRateLimits?: Map<string, unknown> }).__pbRateLimits?.clear();
      return login(request('/api/auth/login', { ...credentials, email: 'locked-member@example.test' }));
    };
    for (let i = 0; i < 5; i++) expect((await attempt()).status).toBe(401);
    const locked = await attempt();
    expect(locked.status).toBe(429);
    expect(Number(locked.headers.get('retry-after'))).toBeGreaterThan(60);
    expect(fetchMock).toHaveBeenCalledTimes(5);
  });

  it('sends a PKCE recovery link that returns to the new-password page', async () => {
    const response = await forgotPassword(request('/api/auth/forgot-password', { email: 'Member@Example.test ' }));
    expect(response.status).toBe(202);
    expect(await response.json()).toEqual({ ok: true });
    const recover = fetchMock.mock.calls.find(([url]) => String(url).includes('/auth/v1/recover'))!;
    expect(new URL(String(recover[0])).searchParams.get('redirect_to')).toBe('http://localhost:3000/api/auth/callback?next=%2Freset-password');
    expect(JSON.parse(String(recover[1]?.body))).toMatchObject({ email: 'member@example.test', code_challenge_method: 's256' });
    expect(response.cookies.getAll().some(c => c.name.startsWith('pb_auth') && c.name.includes('code-verifier') && c.httpOnly)).toBe(true);
  });

  it('limits recovery emails per address', async () => {
    const ask = () => {
      (globalThis as { __pbRateLimits?: Map<string, unknown> }).__pbRateLimits?.clear();
      return forgotPassword(request('/api/auth/forgot-password', { email: 'flood@example.test' }));
    };
    for (let i = 0; i < 3; i++) expect((await ask()).status).toBe(202);
    const limited = await ask();
    expect(limited.status).toBe(429);
    expect(Number(limited.headers.get('retry-after'))).toBeGreaterThan(0);
  });

  it('only lets a recent recovery session set a password without the current one', async () => {
    const body = { newPassword: 'nouveau-mot-de-passe-solide' };
    const ordinary = await resetPassword(request('/api/auth/reset-password', body, sessionCookie(token())));
    expect(ordinary.status).toBe(403);
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'PUT')).toBe(false);

    // Jeton valide, mais récupération vieille d'une heure : la fenêtre de 15 minutes est dépassée.
    const stale = await resetPassword(request('/api/auth/reset-password', body, sessionCookie(staleRecoveryToken())));
    expect(stale.status).toBe(403);
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'PUT')).toBe(false);

    const recovered = await resetPassword(request('/api/auth/reset-password', body, sessionCookie(recoveryToken())));
    expect(recovered.status).toBe(200);
    const update = fetchMock.mock.calls.find(([url, init]) => String(url).endsWith('/auth/v1/user') && init?.method === 'PUT')!;
    expect(JSON.parse(String(update[1]?.body))).toMatchObject({ password: body.newPassword });
  });

  it('answers a recovery request the same way when Supabase limits an existing account', async () => {
    fetchMock.mockImplementation(async (input: string) => {
      if (new URL(String(input)).pathname === '/auth/v1/recover') {
        return Response.json({ code: 'over_email_send_rate_limit', error_code: 'over_email_send_rate_limit', msg: 'For security purposes, you can only request this after 60 seconds.' },
          { status: 429, headers: { 'X-Supabase-Api-Version': '2024-01-01' } });
      }
      throw new Error(`Unexpected auth request: ${input}`);
    });
    const response = await forgotPassword(request('/api/auth/forgot-password', { email: 'member@example.test' }));
    expect(response.status).toBe(202);
    expect(await response.json()).toEqual({ ok: true });
  });

  it('reports a quick connection failure, but not a slow one that an e-mail being sent could explain', async () => {
    fetchMock.mockImplementation(async (input: string) => {
      if (new URL(String(input)).pathname === '/auth/v1/recover') throw new TypeError('fetch failed');
      throw new Error(`Unexpected auth request: ${input}`);
    });
    const down = await forgotPassword(request('/api/auth/forgot-password', { email: 'member@example.test' }));
    expect(down.status).toBe(503);

    const realNow = Date.now.bind(Date);
    let elapsed = 0;
    const clock = vi.spyOn(Date, 'now').mockImplementation(() => realNow() + elapsed);
    try {
      fetchMock.mockImplementation(async (input: string) => {
        if (new URL(String(input)).pathname === '/auth/v1/recover') {
          elapsed += SUPABASE_FETCH_TIMEOUT_MS;
          throw new DOMException('The operation was aborted due to timeout', 'TimeoutError');
        }
        throw new Error(`Unexpected auth request: ${input}`);
      });
      const slow = await forgotPassword(request('/api/auth/forgot-password', { email: 'member@example.test' }));
      expect(slow.status).toBe(202);
      expect(await slow.json()).toEqual({ ok: true });
    } finally {
      clock.mockRestore();
    }
  });

  it('keeps serving the account owner when other clients exhaust the per-address ceiling', async () => {
    vi.stubEnv('TRUST_PROXY_HEADERS', '1');
    const from = (ip: string, path: string, body: unknown) => new NextRequest(`http://localhost:3000${path}`, {
      method: 'POST', body: JSON.stringify(body),
      headers: { 'Content-Type': 'application/json', origin: 'http://localhost:3000', 'x-real-ip': ip },
    });
    // Le titulaire s'est déjà connecté depuis son réseau habituel.
    expect((await login(from('198.51.100.7', '/api/auth/login', credentials))).status).toBe(200);
    // Dix demandes depuis quatre clients, chacun sous ses propres limites.
    for (let i = 0; i < 10; i++) {
      const asked = await forgotPassword(from(`203.0.113.${Math.floor(i / 3) + 1}`, '/api/auth/forgot-password', { email: user.email }));
      expect(asked.status).toBe(202);
    }
    expect((await forgotPassword(from('203.0.113.200', '/api/auth/forgot-password', { email: user.email }))).status).toBe(429);
    expect((await forgotPassword(from('198.51.100.7', '/api/auth/forgot-password', { email: user.email }))).status).toBe(202);
  });

  it('sends a failed reset link to a new request instead of the login page', async () => {
    const failed = await callback(new NextRequest('http://localhost:3000/api/auth/callback?code=used&next=%2Freset-password'));
    expect(failed.headers.get('location')).toBe('http://localhost:3000/forgot-password?error=link_invalid');
    const withoutSession = await proxy(new NextRequest('http://localhost:3000/reset-password'));
    expect(withoutSession.headers.get('location')).toBe('http://localhost:3000/forgot-password?error=link_invalid');

    const requested = await forgotPassword(request('/api/auth/forgot-password', { email: user.email }));
    const opened = await callback(new NextRequest('http://localhost:3000/api/auth/callback?code=valid&next=%2Freset-password', { headers: { cookie: cookieHeader(requested) } }));
    expect(opened.headers.get('location')).toBe('http://localhost:3000/reset-password');

    // Une connexion ordinaire ne mène jamais à la page du nouveau mot de passe.
    const started = await google(request('/api/auth/google', { callbackUrl: '/reset-password' }));
    expect(new URL((await started.json()).url).searchParams.get('redirect_to')).toBe('http://localhost:3000/api/auth/callback?next=%2Fdashboard');
  });

  it('does not contact Supabase to render public pages', async () => {
    const stale = { ...session(), access_token: token(10), expires_at: 10 };
    const cookie = 'pb_auth=base64-' + Buffer.from(JSON.stringify(stale)).toString('base64url');
    const response = await proxy(new NextRequest('http://localhost:3000/', { headers: { cookie } }));
    expect(response.headers.get('location')).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('never returns the Supabase access token from the profile API', async () => {
    vi.stubEnv('EMBEDDED_BACKEND', '1');
    vi.stubEnv('BACKEND_ORIGIN', '');
    vi.stubEnv('BACKEND_INTERNAL_URL', '');
    const response = await embedded(new NextRequest('http://localhost:3000/api/embedded/auth/profile', {
      method: 'PATCH', headers: { authorization: `Bearer ${token()}`, 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Nouveau nom' }),
    }), { params: Promise.resolve({ path: ['auth', 'profile'] }) });
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body).toEqual({ user: expect.objectContaining({ id: user.id, role: 'user' }) });
    expect(JSON.stringify(body)).not.toContain(token());
  });

  it('ends the local session even when Supabase cannot revoke it', async () => {
    const signedIn = await login(request('/api/auth/login'));
    fetchMock.mockImplementation(async () => { throw new TypeError('fetch failed'); });
    const response = await logout(request('/api/auth/logout', {}, cookieHeader(signedIn)));
    expect(response.status).toBe(200);
    expect(response.cookies.getAll()).toEqual(expect.arrayContaining([expect.objectContaining({ name: 'pb_auth', maxAge: 0 })]));
  });

  it('keeps Supabase cookies for seven days of inactivity, not the library default of 400', async () => {
    const response = await login(request('/api/auth/login'));
    const authCookies = response.cookies.getAll().filter(c => /^pb_auth(?:\.\d+)?$/.test(c.name) && c.maxAge !== 0);
    expect(authCookies.length).toBeGreaterThan(0);
    for (const cookie of authCookies) expect(cookie.maxAge).toBe(7 * 24 * 60 * 60);
  });

  it('revokes only the current session and expires its cookies on logout', async () => {
    const signedIn = await login(request('/api/auth/login'));
    const response = await logout(request('/api/auth/logout', {}, cookieHeader(signedIn)));
    expect(response.status).toBe(200);
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/logout?scope=local'))).toBe(true);
    expect(response.cookies.getAll()).toEqual(expect.arrayContaining([expect.objectContaining({ name: 'pb_auth', maxAge: 0 })]));
  });
});

describe('isRecentRecoverySession', () => {
  const jwt = (payload: unknown) => ['e30', Buffer.from(JSON.stringify(payload)).toString('base64url'), 'sig'].join('.');
  const now = 1_800_000_000_000;
  const at = (ms: number) => jwt({ amr: [{ method: 'password', timestamp: now / 1000 - 10 }, { method: 'recovery', timestamp: Math.floor(ms / 1000) }] });

  it('accepts a recovery authenticated within the window (timestamps in seconds)', () => {
    expect(isRecentRecoverySession(at(now - 60_000), now)).toBe(true);
    expect(isRecentRecoverySession(at(now - RECOVERY_SESSION_MAX_AGE_MS), now)).toBe(true);
  });

  it('rejects an old, future-dated or non-recovery authentication', () => {
    expect(isRecentRecoverySession(at(now - RECOVERY_SESSION_MAX_AGE_MS - 1000), now)).toBe(false);
    expect(isRecentRecoverySession(at(now + 5 * 60_000), now)).toBe(false);
    expect(isRecentRecoverySession(jwt({ amr: [{ method: 'password', timestamp: now / 1000 }] }), now)).toBe(false);
    expect(isRecentRecoverySession(jwt({ amr: [{ method: 'recovery', timestamp: String(now / 1000) }] }), now)).toBe(false);
  });

  it('rejects missing or malformed tokens', () => {
    for (const value of [undefined, '', 'pas-un-jwt', 'a.b', jwt({}), jwt({ amr: 'recovery' })]) {
      expect(isRecentRecoverySession(value, now)).toBe(false);
    }
  });
});
