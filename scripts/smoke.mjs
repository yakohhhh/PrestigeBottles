import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import { setTimeout } from 'node:timers/promises';

const testAuth = {
  AUTH_SECRET: randomBytes(32).toString('hex'),
  ADMIN_EMAIL: 'smoke-admin@example.test',
  ADMIN_PASSWORD: randomBytes(24).toString('hex'),
};
const demoEmail = 'smoke-user@example.test';
const demoPassword = randomBytes(24).toString('hex');
const children = [];
let startupError;
function start(args, cwd) {
  const child = spawn(process.execPath, args, { cwd, stdio: 'inherit', env: { ...process.env, ...testAuth, NODE_ENV: 'production' } });
  child.on('error', (error) => { startupError = error; });
  children.push(child);
}
async function check(url, json = false) {
  for (let attempt = 0; attempt < 40; attempt++) {
    if (startupError) throw startupError;
    if (children.some((child) => child.exitCode !== null)) throw new Error('Application exited before smoke checks completed.');
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(6000) });
      assert.equal(response.status, 200, url);
      if (json) assert.equal((await response.json()).status, 'ok');
      console.log(`OK ${url}`);
      return;
    } catch (error) {
      if (attempt === 39) throw error;
      await setTimeout(500);
    }
  }
}

/** Connexion via la route Next : retourne le cookie de session. */
async function login(email, password) {
  const response = await fetch('http://127.0.0.1:3000/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
    signal: AbortSignal.timeout(6000),
  });
  return response;
}

function sessionCookie(response) {
  const cookie = response.headers.getSetCookie().find((c) => c.startsWith('pb_session='));
  assert.ok(cookie, 'expected pb_session cookie');
  return cookie.split(';')[0];
}

async function checkAuthFlows() {
  const registration = await fetch('http://127.0.0.1:3000/api/auth/register', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: demoEmail, password: demoPassword, name: 'Smoke User' }),
  });
  assert.equal(registration.status, 201, 'test user registration should succeed');
  // 1. Sans session, /dashboard redirige vers /login.
  const anonymous = await fetch('http://127.0.0.1:3000/dashboard', { redirect: 'manual', signal: AbortSignal.timeout(6000) });
  assert.ok([307, 308].includes(anonymous.status), `expected redirect for anonymous /dashboard, got ${anonymous.status}`);
  assert.match(anonymous.headers.get('location') ?? '', /\/login/, 'redirect should target /login');
  console.log('OK /dashboard -> /login (anonyme)');

  // 2. Mauvais mot de passe : 401.
  const badLogin = await login(demoEmail, 'wrong-password');
  assert.equal(badLogin.status, 401, 'invalid credentials should return 401');
  console.log('OK login invalide -> 401');

  // 3. Login démo : cookie de session + accès /dashboard.
  const demoLogin = await login(demoEmail, demoPassword);
  assert.equal(demoLogin.status, 200, 'demo login should succeed');
  const demoCookie = sessionCookie(demoLogin);
  const dashboard = await fetch('http://127.0.0.1:3000/dashboard', {
    headers: { cookie: demoCookie },
    redirect: 'manual',
    signal: AbortSignal.timeout(15000),
  });
  assert.equal(dashboard.status, 200, 'authenticated /dashboard should be 200');
  console.log('OK /dashboard (session demo)');

  // 4. Un user non-admin est redirigé hors de /admin.
  const adminAsUser = await fetch('http://127.0.0.1:3000/admin', {
    headers: { cookie: demoCookie },
    redirect: 'manual',
    signal: AbortSignal.timeout(6000),
  });
  assert.ok([307, 308].includes(adminAsUser.status), `expected redirect for non-admin /admin, got ${adminAsUser.status}`);
  assert.match(adminAsUser.headers.get('location') ?? '', /\/dashboard/, 'non-admin should be sent to /dashboard');
  console.log('OK /admin -> /dashboard (non-admin)');

  // 5. L'admin accède à /admin.
  const adminLogin = await login(testAuth.ADMIN_EMAIL, testAuth.ADMIN_PASSWORD);
  assert.equal(adminLogin.status, 200, 'admin login should succeed');
  const adminCookie = sessionCookie(adminLogin);
  const adminPage = await fetch('http://127.0.0.1:3000/admin', {
    headers: { cookie: adminCookie },
    redirect: 'manual',
    signal: AbortSignal.timeout(15000),
  });
  assert.equal(adminPage.status, 200, 'admin /admin should be 200');
  console.log('OK /admin (session admin)');
}

try {
  start(['dist/main.js'], new URL('../backend/', import.meta.url));
  start(['node_modules/next/dist/bin/next', 'start', '--port', '3000'], new URL('../', import.meta.url));
  await check('http://127.0.0.1:3001/api/health', true);
  await check('http://127.0.0.1:3000/');
  await check('http://127.0.0.1:3000/login');
  await check('http://127.0.0.1:3000/backend-api/health', true);
  await checkAuthFlows();
} finally {
  for (const child of children) child.kill('SIGTERM');
}
