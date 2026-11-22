import test from 'node:test';
import assert from 'node:assert/strict';
import { checkPersistentStorage, deploymentUrl, healthTarget, probeDeployment, productionUrl } from './deployment-check.mjs';

const origin = 'https://prestige-example.vercel.app/';
const response = (status, location) => new Response(null, { status, headers: location ? { location } : {} });
test('deployment URL rejects non-Vercel hosts, HTTP and embedded credentials', () => {
  for (const url of ['http://a.vercel.app', 'https://a.vercel.app.evil.test', 'https://user:secret@a.vercel.app', 'https://a.vercel.app:8443']) {
    assert.throws(() => deploymentUrl(url));
  }
  assert.equal(deploymentUrl(origin).href, origin);
});
test('successful HTTP response confirms availability', async () => {
  assert.deepEqual(await probeDeployment(origin, async () => response(200)), { accessible: true, url: origin });
});
test('same-origin application redirects are followed', async () => {
  const calls = [];
  const result = await probeDeployment(origin, async (url) => {
    calls.push(url);
    return calls.length === 1 ? response(307, '/dashboard') : response(200);
  });
  assert.equal(result.accessible, true);
  assert.deepEqual(calls, [origin, origin + 'dashboard']);
});
test('Vercel SSO is reported as inaccessible, without requesting the login page', async () => {
  let calls = 0;
  const result = await probeDeployment(origin, async () => {
    calls++;
    return response(302, 'https://vercel.com/sso-api?redirect=private');
  });
  assert.deepEqual(result, { accessible: false, reason: 'Vercel Authentication' });
  assert.equal(calls, 1);
});
test('unexpected external redirects and HTTP errors remain failures', async () => {
  await assert.rejects(probeDeployment(origin, async () => response(302, 'https://example.com/')), /outside/);
  for (const status of [401, 403, 404, 500, 503]) {
    await assert.rejects(probeDeployment(origin, async () => response(status)), new RegExp(`HTTP ${status}`));
  }
});
test('redirect loops terminate', async () => {
  await assert.rejects(probeDeployment(origin, async () => response(302, '/')), /five redirects/);
});

const production = new URL('https://prestige.example/');
const sso = () => response(302, 'https://vercel.com/sso-api?redirect=private');
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
test('production domain accepts a custom HTTPS origin and rejects HTTP, credentials and ports', () => {
  assert.equal(productionUrl(''), null);
  assert.equal(productionUrl(undefined), null);
  assert.equal(productionUrl('prestige.example').href, 'https://prestige.example/');
  assert.equal(productionUrl('https://prestige.example/marche?x=1').href, 'https://prestige.example/');
  for (const url of ['http://prestige.example', 'https://user:secret@prestige.example', 'https://prestige.example:8443']) {
    assert.throws(() => productionUrl(url), /PRODUCTION_URL/);
  }
});
test('protected production deployment is checked on the public production domain', async () => {
  const calls = [];
  const result = await healthTarget({
    deployment: origin, environment: 'Production', production,
    fetcher: async (url) => { calls.push(url); return url.startsWith(origin) ? sso() : response(200); },
  });
  assert.deepEqual(result, { accessible: true, url: production.href, fallback: true });
  assert.deepEqual(calls, [origin, production.href]);
});
test('protected production fails only when no public domain is reachable', async () => {
  await assert.rejects(healthTarget({ deployment: origin, environment: 'Production', production: null, fetcher: async () => sso() }), /PRODUCTION_URL is not set/);
  await assert.rejects(healthTarget({ deployment: origin, environment: 'Production', production, fetcher: async () => sso() }), /both require Vercel Authentication/);
  await assert.rejects(
    healthTarget({ deployment: origin, environment: 'Production', production, fetcher: async (url) => (url.startsWith(origin) ? sso() : response(503)) }),
    /HTTP 503/,
  );
});
test('public deployments and private previews never probe the production domain', async () => {
  const calls = [];
  const fetcher = (mode) => async (url) => { calls.push(url); return mode === 'sso' ? sso() : response(200); };
  assert.deepEqual(await healthTarget({ deployment: origin, environment: 'Production', production, fetcher: fetcher('ok') }), { accessible: true, url: origin, fallback: false });
  assert.deepEqual(await healthTarget({ deployment: origin, environment: 'Preview', production, fetcher: fetcher('sso') }), { accessible: false, reason: 'Vercel Authentication', fallback: false });
  assert.deepEqual(calls, [origin, origin]);
});
test('production storage must be Supabase, never the instance memory', async () => {
  let requested;
  const ok = await checkPersistentStorage(production, async (url) => { requested = url; return json({ databaseConfigured: true, storage: 'supabase' }); });
  assert.deepEqual(ok, { storage: 'supabase' });
  assert.equal(requested, 'https://prestige.example/backend-api/market/overview');
  await assert.rejects(checkPersistentStorage(production, async () => json({ databaseConfigured: false, storage: 'memoire' })), /databaseConfigured: false, storage: memoire/);
  await assert.rejects(checkPersistentStorage(production, async () => json({ databaseConfigured: false, storage: 'aucun' })), /not persistent/);
  await assert.rejects(checkPersistentStorage(production, async () => json({ message: 'indisponible' }, 503)), /HTTP 503/);
});
