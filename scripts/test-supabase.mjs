import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { createClient } from '@supabase/supabase-js';

// Supabase CLI owns the isolated local stack from supabase/config.toml.
// No cloud credentials are accepted; tokens and test emails are never logged.
const local = JSON.parse(execFileSync('npm', ['exec', '--yes', '--package=supabase@2.118.0', '--', 'supabase', 'status', '-o', 'json'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }));
const authUrl = new URL(local.API_URL);
assert.ok(['127.0.0.1', 'localhost'].includes(authUrl.hostname), 'Tests require a local Supabase instance');
const key = local.PUBLISHABLE_KEY || local.ANON_KEY;
const secretKey = local.SERVICE_ROLE_KEY || local.SECRET_KEY;
const admin = createClient(local.API_URL, secretKey, { auth: { persistSession: false, autoRefreshToken: false } });
const origin = 'http://localhost:3000';
const mailUrl = local.MAILPIT_URL || local.INBUCKET_URL || 'http://127.0.0.1:54334';
const accounts = [];
const env = { ...process.env, NODE_ENV: 'production', NEXT_PUBLIC_SUPABASE_URL: local.API_URL,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: key, AUTH_SECRET: randomBytes(32).toString('hex'),
  // Account deletion needs the server key (#262); application data stays in memory, as before.
  SUPABASE_SECRET_KEY: secretKey, PB_DISABLE_DATABASE: '1',
  BACKEND_ORIGIN: '', BACKEND_INTERNAL_URL: '', VERCEL: '', PORT: '3001' };
let children = [];

async function stop() {
  const running = children;
  children = [];
  await Promise.all(running.map(child => new Promise(resolve => {
    if (child.exitCode !== null) return resolve();
    const timer = setTimeout(() => child.kill('SIGKILL'), 5000);
    child.once('exit', () => { clearTimeout(timer); resolve(); });
    child.kill('SIGTERM');
  })));
}

async function start(mode) {
  const options = { env: { ...env, EMBEDDED_BACKEND: mode === 'embedded' ? '1' : '' }, stdio: 'ignore' };
  if (mode === 'nest') children.push(spawn(process.execPath, ['backend/dist/main.js'], options));
  children.push(spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '--port', '3000'], options));
  for (let i = 0; i < 120; i++) {
    if (children.some(c => c.exitCode !== null)) throw new Error(`A ${mode} test server exited during startup`);
    try {
      const response = await fetch(`${origin}/backend-api/health`);
      if (response.ok) return;
    } catch { /* wait for startup */ }
    await delay(500);
  }
  throw new Error(`Timed out starting ${mode} test servers`);
}

function browser() {
  const jar = new Map();
  async function request(path, method = 'GET', body) {
    const response = await fetch(new URL(path, origin), { method, redirect: 'manual', headers: {
      Origin: origin, 'Content-Type': 'application/json', Cookie: [...jar].map(([n, v]) => `${n}=${v}`).join('; '),
    }, body: body === undefined ? undefined : JSON.stringify(body) });
    for (const cookie of response.headers.getSetCookie()) {
      const [pair] = cookie.split(';');
      const equals = pair.indexOf('=');
      const name = pair.slice(0, equals);
      if (/max-age=0/i.test(cookie)) jar.delete(name);
      else jar.set(name, pair.slice(equals + 1));
      if (name.startsWith('pb_auth') && !/max-age=0/i.test(cookie)) {
        assert.match(cookie, /HttpOnly/i, 'Auth cookies must be HttpOnly');
        assert.match(cookie, /Secure/i, 'Production auth cookies must be Secure');
      }
    }
    return response;
  }
  function session() {
    const value = jar.get('pb_auth') || [...jar].filter(([n]) => /^pb_auth\.\d+$/.test(n)).sort(([a], [b]) => Number(a.split('.')[1]) - Number(b.split('.')[1])).map(([, v]) => v).join('');
    assert.ok(value, 'Authenticated cookie must exist');
    return JSON.parse(Buffer.from(decodeURIComponent(value).replace(/^base64-/, ''), 'base64url').toString());
  }
  return { request, jar, session };
}

/** HTML of the newest email to `email`, once at least `count` have arrived (Mailpit lists newest first). */
async function latestMail(email, count = 1) {
  for (let i = 0; i < 30; i++) {
    const listing = await (await fetch(`${mailUrl}/api/v1/messages`)).json();
    const messages = listing.messages?.filter(m => m.To?.some(recipient => recipient.Address === email)) ?? [];
    if (messages.length >= count) return (await (await fetch(`${mailUrl}/api/v1/message/${messages[0].ID}`)).json()).HTML ?? '';
    await delay(300);
  }
  throw new Error('Local email was not captured');
}

async function confirmationLink(email) {
  const match = (await latestMail(email)).match(/href="([^"]*\/auth\/v1\/verify[^\"]*)"/);
  assert.ok(match, 'The confirmation email must contain the verification link');
  return match[1].replaceAll('&amp;', '&');
}

// Emails follow user_metadata.locale (#203): one witness phrase per language and template.
const MAIL_TEXT = {
  es: { confirmation: 'Confirma tu cuenta', recovery: 'Restablece tu contraseña' },
  fr: { confirmation: 'Confirmez votre compte', recovery: 'Réinitialisez votre mot de passe' },
};
function assertMailLanguage(html, locale, template) {
  const other = locale === 'es' ? 'fr' : 'es';
  assert.ok(html.includes(MAIL_TEXT[locale][template]), `The ${template} email must be in ${locale}`);
  assert.ok(!html.includes(MAIL_TEXT[other][template]), `The ${template} email must not be in ${other}`);
}

/** Valuation history (#225 review): comparables copy sale facts; only the server (secret key) may read them. */
async function assertValuationComparablesHidden(client, who) {
  const hidden = await client.from('wine_valuations').select('comparables').limit(1);
  assert.equal(hidden.error?.code, '42501', `wine_valuations.comparables must not be readable by ${who}`);
  const visible = await client.from('wine_valuations').select('id, as_of, basis, estimate_mid, comparables_count, sources').limit(1);
  assert.equal(visible.error, null, `wine_valuations public columns must stay readable by ${who}`);
}

try {
  await assertValuationComparablesHidden(createClient(local.API_URL, key, { auth: { persistSession: false, autoRefreshToken: false } }), 'anon');
  assert.equal((await admin.from('wine_valuations').select('comparables').limit(1)).error, null, 'The server must still read comparables');

  for (const mode of ['embedded', 'nest']) {
    await start(mode);
    const page = browser();
    const email = `auth-${randomUUID()}@example.test`;
    const password = randomBytes(24).toString('base64url');
    // One run per language: the interface language at sign-up is saved in user_metadata.locale.
    const locale = mode === 'embedded' ? 'es' : 'fr';
    page.jar.set('pb_locale', locale);
    accounts.push(email);
    let response = await page.request('/dashboard/cave');
    assert.equal(response.status, 307, 'Anonymous dashboard access must redirect');
    assert.equal((await page.request('/backend-api/bottles')).status, 401);
    response = await page.request('/api/auth/register', 'POST', { email, password, name: 'Local integration test', callbackUrl: '/dashboard/cave', adultDeclaration: true });
    assert.equal(response.status, 201, 'Registration must succeed');
    assert.equal((await response.json()).requiresEmailConfirmation, true);
    assert.equal((await page.request('/api/auth/login', 'POST', { email, password })).status, 403, 'Unconfirmed email must not log in');
    assertMailLanguage(await latestMail(email), locale, 'confirmation');
    const verification = await fetch(await confirmationLink(email), { redirect: 'manual' });
    assert.equal(verification.status, 303, 'Supabase must confirm the email');
    const callback = verification.headers.get('location');
    assert.equal(new URL(callback).origin, origin, 'Confirmation callback must stay on the app');
    response = await page.request(callback);
    assert.equal(response.status, 307, 'PKCE callback must redirect');
    assert.equal(new URL(response.headers.get('location')).pathname, '/dashboard/cave');
    const identity = (await (await page.request('/api/auth/session')).json()).user;
    assert.equal(identity.email, email);
    assert.equal(identity.role, 'user');
    assert.equal((await page.request('/backend-api/auth/me')).status, 200, 'API must accept the Supabase identity');
    assert.equal((await page.request('/backend-api/bottles')).status, 200);
    assert.equal((await page.request('/backend-api/admin/stats')).status, 403, 'Member must not access admin stats');
    response = await page.request('/api/auth/profile', 'PATCH', { name: 'Persistent Supabase profile' });
    assert.equal(response.status, 200, 'Profile update must succeed');

    // Restart both application processes: identity and profile live in Supabase.
    await stop();
    await start(mode);
    const persisted = (await (await page.request('/api/auth/session')).json()).user;
    assert.equal(persisted.id, identity.id);
    assert.equal(persisted.name, 'Persistent Supabase profile');

    // User-writable metadata cannot turn a member into an administrator.
    const authenticated = createClient(local.API_URL, key, { auth: { persistSession: false, autoRefreshToken: false } });
    assert.equal((await authenticated.auth.setSession({ access_token: page.session().access_token, refresh_token: page.session().refresh_token })).error, null);
    await assertValuationComparablesHidden(authenticated, 'a member');
    assert.equal((await authenticated.auth.updateUser({ data: { role: 'admin' } })).error, null);
    assert.equal((await page.request('/backend-api/admin/stats')).status, 403);

    // Force the cookie expiry marker into the past: the SDK must actually rotate through Auth.
    const oldSession = page.session();
    [...page.jar.keys()].filter(n => /^pb_auth(?:\.\d+)?$/.test(n)).forEach(n => page.jar.delete(n));
    page.jar.set('pb_auth', 'base64-' + Buffer.from(JSON.stringify({ ...oldSession, expires_at: 10 })).toString('base64url'));
    assert.equal((await page.request('/api/auth/session')).status, 200);
    assert.ok(page.session().refresh_token !== oldSession.refresh_token, 'Refresh token must rotate');
    assert.equal((await page.request('/api/auth/password', 'POST', { currentPassword: 'incorrect-password', newPassword: password + '-new' })).status, 401);
    assert.equal((await page.request('/api/auth/password', 'POST', { currentPassword: password, newPassword: password + '-new' })).status, 200);
    const beforeLogout = page.session();
    assert.equal((await page.request('/api/auth/logout', 'POST')).status, 200);
    assert.equal((await page.request('/backend-api/bottles')).status, 401);
    const revoked = await fetch(`${local.API_URL}/auth/v1/token?grant_type=refresh_token`, {
      method: 'POST', headers: { apikey: key, 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh_token: beforeLogout.refresh_token }),
    });
    assert.ok(!revoked.ok, 'Logged-out refresh token must be revoked');
    assert.equal((await page.request('/api/auth/login', 'POST', { email, password: password + '-new' })).status, 200);
    assert.equal((await page.request('/api/auth/forgot-password', 'POST', { email })).status, 202, 'Recovery request must be accepted');
    assertMailLanguage(await latestMail(email, 2), locale, 'recovery');

    // Export, then erasure: real cascade, audit entry without personal data, closed session (#262).
    response = await page.request('/backend-api/account/export');
    assert.equal(response.status, 200, 'Account export must succeed');
    assert.equal((await response.json()).compte.email, email);
    const seeded = await admin.from('cellar_bottles').insert({ owner_id: identity.id, nom: 'Deletion test', millesime: '2015', quantite: 1 });
    assert.equal(seeded.error, null, 'The test bottle must be created');
    const auditCount = async () => {
      const { count, error } = await admin.from('account_audit_log').select('*', { count: 'exact', head: true });
      assert.equal(error, null, 'The server must read the audit log');
      return count;
    };
    const auditBefore = await auditCount();
    assert.equal((await page.request('/api/auth/delete-account', 'POST', { password: 'incorrect-password' })).status, 401);
    assert.equal((await admin.from('cellar_bottles').select('id').eq('owner_id', identity.id)).data.length, 1, 'A wrong password must delete nothing');
    const beforeDeletion = page.session();
    assert.equal((await page.request('/api/auth/delete-account', 'POST', { password: password + '-new' })).status, 200, 'Account deletion must succeed');
    assert.ok(![...page.jar.keys()].some(name => name.startsWith('pb_auth')), 'Deletion must clear the session cookies');
    for (const [table, column] of [['cellar_bottles', 'owner_id'], ['profiles', 'id']]) {
      const left = await admin.from(table).select('*').eq(column, identity.id);
      assert.equal(left.error, null);
      assert.equal(left.data.length, 0, `${table} must be erased with the account`);
    }
    assert.equal(await auditCount(), auditBefore + 1, 'Deletion must be audited once');
    const hiddenAudit = await authenticated.from('account_audit_log').select('*');
    assert.ok(hiddenAudit.error || hiddenAudit.data.length === 0, 'Members must not read the audit log');
    const staleToken = await fetch(`${origin}/backend-api/bottles`, { headers: { Authorization: `Bearer ${beforeDeletion.access_token}` } });
    assert.equal(staleToken.status, 401, 'A deleted account token must be rejected');
    assert.equal((await page.request('/api/auth/login', 'POST', { email, password: password + '-new' })).status, 401);
    console.log(`Supabase ${mode} (${locale}): confirmation and recovery emails, PKCE, persistence, API guards, role isolation, refresh, profile, password, logout, export and account deletion passed`);
    await stop();
  }
} finally {
  await stop();
  // Delete only the unique accounts created by this run, even after a failed assertion.
  const { data } = await admin.auth.admin.listUsers({ perPage: 1000 });
  for (const user of data?.users ?? []) if (accounts.includes(user.email)) await admin.auth.admin.deleteUser(user.id);
}
