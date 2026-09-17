import test from 'node:test';
import assert from 'node:assert/strict';
import { deploymentUrl, probeDeployment } from './deployment-check.mjs';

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
