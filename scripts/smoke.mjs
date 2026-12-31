import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import { setTimeout } from 'node:timers/promises';

const testAuth = {
  AUTH_SECRET: randomBytes(32).toString('hex'),
  NEXT_PUBLIC_SUPABASE_URL: '',
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: '',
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
    body: JSON.stringify({ email: demoEmail, password: demoPassword, name: 'Smoke User', adultDeclaration: true }),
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

  // 6. Les API de cave exigent une session (revue PR #103, P1.1).
  const anonymousApi = await fetch('http://127.0.0.1:3000/backend-api/bottles', { signal: AbortSignal.timeout(6000) });
  assert.equal(anonymousApi.status, 401, 'anonymous /backend-api/bottles should be 401');
  const authenticatedApi = await fetch('http://127.0.0.1:3000/backend-api/bottles', {
    headers: { cookie: demoCookie },
    signal: AbortSignal.timeout(6000),
  });
  assert.equal(authenticatedApi.status, 200, 'authenticated /backend-api/bottles should be 200');
  console.log('OK API cave protégée (401 anonyme, 200 avec session)');

  // 7. Isolation entre utilisateurs : B ne voit/supprime pas les bouteilles de A.
  const createBottle = await fetch('http://127.0.0.1:3000/backend-api/bottles', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', cookie: demoCookie },
    body: JSON.stringify({
      nom: 'Bouteille Smoke A', appellation: 'AOC Test', region: 'Loire', millesime: '2020',
      quantite: 1, valeurUnitaire: 25, confiance: 80, liquidite: 50, tendance12m: 1,
    }),
    signal: AbortSignal.timeout(6000),
  });
  assert.ok([200, 201].includes(createBottle.status), `bottle creation should succeed, got ${createBottle.status}`);
  const bottleA = await createBottle.json();

  const otherRegistration = await fetch('http://127.0.0.1:3000/api/auth/register', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'smoke-other@example.test', password: demoPassword, name: 'Smoke Other', adultDeclaration: true }),
  });
  assert.equal(otherRegistration.status, 201, 'second user registration should succeed');
  const otherCookie = sessionCookie(otherRegistration);

  const crossRead = await fetch(`http://127.0.0.1:3000/backend-api/bottles/${bottleA.id}`, {
    headers: { cookie: otherCookie }, signal: AbortSignal.timeout(6000),
  });
  assert.equal(crossRead.status, 404, 'user B must not read user A bottle');
  const crossDelete = await fetch(`http://127.0.0.1:3000/backend-api/bottles/${bottleA.id}`, {
    method: 'DELETE', headers: { cookie: otherCookie }, signal: AbortSignal.timeout(6000),
  });
  assert.equal(crossDelete.status, 404, 'user B must not delete user A bottle');
  const stillThere = await fetch(`http://127.0.0.1:3000/backend-api/bottles/${bottleA.id}`, {
    headers: { cookie: demoCookie }, signal: AbortSignal.timeout(6000),
  });
  assert.equal(stillThere.status, 200, 'user A bottle must remain intact');
  console.log('OK isolation des caves entre utilisateurs');

  await checkQuotes(demoCookie);
  await checkCatalog(demoCookie, adminCookie);
  await checkFrozenModules(demoCookie);
  // En dernier : épuise la limite de connexions de cette IP (#63).
  await checkLoginLimit();
}

/**
 * Cœur du produit (#212), dans les deux modes backend : une cote quand le vin a
 * au moins 3 ventes, une abstention sans chiffre sinon, et la recherche de
 * marché qui les explique. Le vin coté est choisi dans les données du serveur :
 * une vente sort du calcul après 36 mois, un vin écrit en dur perdrait sa cote.
 */
async function checkQuotes(cookie) {
  const api = 'http://127.0.0.1:3000/backend-api';
  const call = async (path, status, body) => {
    const response = await fetch(`${api}/${path}`, {
      method: body ? 'POST' : 'GET',
      headers: { cookie, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(20_000),
    });
    assert.equal(response.status, status, `${path} should be ${status}`);
    return response.json();
  };
  const inCellar = async (nom, appellation, region, millesime) => {
    const bottle = await call('bottles', 201, {
      nom, appellation, region, millesime, quantite: 1, valeurUnitaire: 0, confiance: 0, liquidite: 0, tendance12m: 0,
    });
    return (await call(`insights/bottles/${bottle.id}`, 200)).valuation;
  };

  // Serveur neuf : les ventes versionnées se chargent dans les secondes qui suivent le démarrage.
  let wine;
  for (let attempt = 0; attempt < 20 && !wine; attempt++) {
    if (attempt > 0) await setTimeout(2000);
    const { items } = await call('market/wines?pageSize=100', 200);
    wine = items.find((item) => item.basis === 'ventes-comparables' && item.comparablesCount >= 3);
  }
  assert.ok(wine, 'no quoted wine in the versioned sales (faits-publics.data.ts)');

  const quoted = await inCellar(wine.wineName, wine.appellationName ?? wine.wineName, wine.region, wine.vintage);
  assert.equal(quoted.status, 'valide', `${wine.wineName} ${wine.vintage} should be quoted`);
  assert.ok(quoted.stats.comparablesCount >= 3, 'a quote needs at least 3 comparable sales');
  assert.ok(0 < quoted.estimatedLow && quoted.estimatedLow <= quoted.estimatedMid && quoted.estimatedMid <= quoted.estimatedHigh, 'a quote is an ordered range');
  const found = await call('market/lookup', 200, { name: wine.wineName, vintage: wine.vintage });
  assert.ok(found.salesCount >= 3, 'market lookup should list the sales behind the quote');
  console.log(`OK cote : ${wine.wineName} ${wine.vintage}, ${quoted.stats.comparablesCount} ventes`);

  const unsold = await inCellar('Cuvée Sans Vente', 'Chinon', 'Loire', '2018');
  assert.equal(unsold.status, 'donnees-insuffisantes', 'a wine without sales must not be quoted');
  assert.deepEqual([unsold.estimatedLow, unsold.estimatedMid, unsold.estimatedHigh], [null, null, null], 'an abstention shows no figure');
  const missing = await call('market/lookup', 200, { name: 'Cuvée Sans Vente', vintage: '2018' });
  assert.deepEqual([missing.salesCount, missing.match], [0, null], 'market lookup should find nothing for an unknown wine');
  console.log('OK abstention : vin sans vente, aucun chiffre');
}

/**
 * Catalogue produits (#26) : lecture publique filtrée, écriture réservée à l'admin.
 * Le catalogue démarre vide (aucune donnée de démonstration) : le test crée
 * ses références avant de lire la liste.
 */
async function checkCatalog(userCookie, adminCookie) {
  const api = 'http://127.0.0.1:3000/backend-api';
  const product = {
    name: 'Cuvée Smoke', description: 'Référence de smoke test', price: 80, category: 'vins', subcategory: 'vins-blancs',
    brand: 'Domaine Smoke', volume: 750, alcoholPercentage: 13, vintage: '2021', region: 'Loire', stock: 3,
  };
  const create = (cookie, body = product) => fetch(`${api}/products`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(cookie ? { cookie } : {}) },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(6000),
  });
  assert.equal((await create()).status, 401, 'anonymous product creation should be 401');
  assert.equal((await create(userCookie)).status, 403, 'non-admin product creation should be 403');
  assert.equal((await create(adminCookie, { ...product, price: 42 })).status, 400, 'a product under 50 EUR should be 400');
  const created = await create(adminCookie);
  assert.equal(created.status, 201, 'admin product creation should be 201');
  const saved = await created.json();
  const pricier = await create(adminCookie, { ...product, name: 'Cuvée Smoke Prestige', price: 640 });
  assert.equal(pricier.status, 201, 'second admin product creation should be 201');
  const savedPricier = await pricier.json();

  const listing = await fetch(`${api}/products?category=vins&priceMax=1000&sortBy=price&sortOrder=asc`, { signal: AbortSignal.timeout(6000) });
  assert.equal(listing.status, 200, 'anonymous catalogue listing should be 200');
  const page = await listing.json();
  assert.ok(page.items.some((item) => item.id === saved.id), 'created product should be listed');
  assert.ok(page.items.every((item) => item.category === 'vins' && item.price <= 1000), 'catalogue filters should apply');
  const prices = page.items.map((item) => item.price);
  assert.deepEqual(prices, [...prices].sort((a, b) => a - b), 'catalogue should be sorted by price');
  const invalid = await fetch(`${api}/products?pageSize=1000`, { signal: AbortSignal.timeout(6000) });
  assert.equal(invalid.status, 400, 'invalid catalogue query should be 400');
  await fetch(`${api}/products/${savedPricier.id}`, { method: 'DELETE', headers: { cookie: adminCookie }, signal: AbortSignal.timeout(6000) });

  const read = await fetch(`${api}/products/${saved.slug}`, { signal: AbortSignal.timeout(6000) });
  assert.equal(read.status, 200, 'created product should be publicly readable by slug');
  const removed = await fetch(`${api}/products/${saved.id}`, {
    method: 'DELETE', headers: { cookie: adminCookie }, signal: AbortSignal.timeout(6000),
  });
  assert.equal(removed.status, 200, 'admin product deletion should be 200');
  const gone = await fetch(`${api}/products/${saved.slug}`, { signal: AbortSignal.timeout(6000) });
  assert.equal(gone.status, 404, 'deleted product should be 404');
  console.log('OK catalogue produits (lecture publique, écriture admin)');
}

/**
 * #210 : modules gelés désactivés en production, dans les deux modes backend.
 * Connecté, pour que le 404 ne soit pas masqué par un 401 ; corps valides, pour
 * qu'il ne le soit pas par un 400.
 */
async function checkFrozenModules(cookie) {
  const api = 'http://127.0.0.1:3000/backend-api';
  const requests = [
    ['GET', 'listings'], ['POST', 'listings', {}], ['GET', 'cart'], ['PUT', 'cart', { items: [] }],
    ['GET', 'storage/warehouses'], ['POST', 'ai/query', { question: 'Quelles bouteilles boire ?' }],
  ];
  for (const [method, path, body] of requests) {
    const response = await fetch(`${api}/${path}`, {
      method,
      headers: { cookie, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(6000),
    });
    assert.equal(response.status, 404, `${method} /${path} must be 404 in production`);
  }
  for (const [page, target] of [['/dashboard/marketplace', '/dashboard'], ['/dashboard/checkout', '/dashboard'], ['/cart', '/']]) {
    const response = await fetch(`http://127.0.0.1:3000${page}`, { headers: { cookie }, redirect: 'manual', signal: AbortSignal.timeout(6000) });
    assert.equal(response.status, 307, `${page} must redirect in production`);
    assert.equal(new URL(response.headers.get('location'), 'http://127.0.0.1:3000').pathname, target, `${page} must redirect to ${target}`);
  }
  console.log('OK modules gelés : API 404 et pages redirigées en production');
}

/** #63 : la connexion est limitée par HTTP (429 + Retry-After), dans les deux modes backend. */
async function checkLoginLimit() {
  for (let attempt = 1; attempt <= 8; attempt++) {
    const response = await login(`smoke-limit-${attempt}@example.test`, 'wrong-password');
    if (response.status === 429) {
      assert.ok(Number(response.headers.get('retry-after')) > 0, 'a rate-limited login must send Retry-After');
      console.log(`OK connexion limitée après ${attempt - 1} essais (429 + Retry-After)`);
      return;
    }
    assert.equal(response.status, 401, `unexpected status ${response.status} for a failed login`);
  }
  assert.fail('login was never rate limited');
}

/** #51 : /metrics n'est jamais public (production sans METRICS_TOKEN, proxy Next). */
async function checkMetricsProtection() {
  if (process.env.EMBEDDED_BACKEND !== '1') {
    const direct = await fetch('http://127.0.0.1:3001/metrics', { signal: AbortSignal.timeout(6000) });
    assert.equal(direct.status, 401, 'production /metrics without METRICS_TOKEN must be refused');
  }
  // `fetch` normalise `..` avant l'envoi : le refus des segments `.`/`..` est testé
  // unitairement (__tests__/backend-api-proxy.test.ts).
  const proxied = await fetch('http://127.0.0.1:3000/backend-api/metrics', { signal: AbortSignal.timeout(6000) });
  assert.notEqual(proxied.status, 200, '/backend-api/metrics must not expose metrics');
  assert.doesNotMatch(await proxied.text(), /pb_http_requests_total/, '/backend-api/metrics must not expose metrics');
  console.log('OK /metrics protégé (direct et via le proxy)');
}

try {
  if (process.env.EMBEDDED_BACKEND !== '1') start(['dist/main.js'], new URL('../backend/', import.meta.url));
  start(['node_modules/next/dist/bin/next', 'start', '--port', '3000'], new URL('../', import.meta.url));
  if (process.env.EMBEDDED_BACKEND !== '1') await check('http://127.0.0.1:3001/api/health', true);
  await check('http://127.0.0.1:3000/');
  await check('http://127.0.0.1:3000/login');
  await check('http://127.0.0.1:3000/backend-api/health', true);
  await checkAuthFlows();
  await checkMetricsProtection();
} finally {
  for (const child of children) child.kill('SIGTERM');
}
