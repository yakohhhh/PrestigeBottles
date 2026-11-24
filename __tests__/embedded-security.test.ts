// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { SignJWT } from 'jose';
import { randomBytes } from 'node:crypto';
import { GET as handle } from '@/app/api/embedded/[...path]/route';
import { validateDto, readBoundedBody } from '@/lib/server/validation';
import { RegisterDto } from '@/backend/src/auth/dto/register.dto';
import { proxyClientHeaders, verifiedProxyClientIp } from '@/backend/src/common/proxy-client-ip';
import { limitEmbeddedRequest } from '@/lib/server/embedded-rate-limit';
import { isEmbeddedBackend } from '@/lib/server/embedded-mode';
import { LocalSnapshotSource } from '@/backend/src/market/sources/local-snapshot.source';

beforeEach(() => { vi.stubEnv('EMBEDDED_BACKEND', '1'); vi.stubEnv('BACKEND_ORIGIN', ''); vi.stubEnv('BACKEND_INTERNAL_URL', ''); });
afterEach(() => vi.unstubAllEnvs());
async function token(id: string) {
  return new SignJWT({ email: id + '@example.test', name: id, role: 'user' }).setSubject(id).setIssuedAt().setExpirationTime('1h')
    .setProtectedHeader({ alg: 'HS256' }).sign(new TextEncoder().encode(process.env.AUTH_SECRET || 'prestige-bottles-dev-secret-change-me'));
}
async function request(path: string, method = 'GET', body?: unknown, id?: string) {
  const headers = new Headers();
  if (id) headers.set('authorization', 'Bearer ' + await token(id));
  if (body && !(body instanceof FormData)) headers.set('content-type', 'application/json');
  return handle(new NextRequest('http://localhost/api/embedded/' + path, { method, headers, body: body instanceof FormData ? body : body === undefined ? undefined : JSON.stringify(body) }), { params: Promise.resolve({ path: path.split('/') }) });
}
const bottle = { nom: 'Test', appellation: 'Margaux', region: 'Bordeaux', millesime: '2015', quantite: 1, valeurUnitaire: 100, confiance: 50, liquidite: 50, tendance12m: 0 };

describe('embedded API security', () => {
  it('rejects anonymous cellar access', async () => {
    expect((await request('bottles')).status).toBe(401);
  });
  it('prevents overwriting another user bottle through a submitted id', async () => {
    const created = await request('bottles', 'POST', bottle, 'owner-a');
    expect(created.status).toBe(201);
    const saved = await created.json();
    expect((await request('bottles', 'POST', { ...bottle, id: saved.id }, 'owner-b')).status).toBe(400);
    expect((await request('bottles/' + saved.id, 'PUT', { ownerId: 'owner-b' }, 'owner-a')).status).toBe(400);
    expect((await request('bottles/' + saved.id, 'DELETE', undefined, 'owner-b')).status).toBe(404);
    expect((await request('bottles/' + saved.id, 'GET', undefined, 'owner-a')).status).toBe(200);
  });
  it('serves grouped cellar valuations and histories, validated and scoped to the owner (#257)', async () => {
    expect((await request('insights/bottles')).status).toBe(401);
    const created = await (await request('bottles', 'POST', bottle, 'grouped-owner')).json();
    const withQuery = async (path: string, query: string, id: string) => handle(new NextRequest(`http://localhost/api/embedded/${path}?${query}`, { headers: { authorization: 'Bearer ' + await token(id) } }), { params: Promise.resolve({ path: path.split('/') }) });
    const page = await withQuery('insights/bottles', 'page=1&pageSize=50', 'grouped-owner');
    expect(page.status).toBe(200);
    expect(await page.json()).toMatchObject({ total: 1, page: 1, pageSize: 50, totalPages: 1, items: [{ bottle: { id: created.id } }] });
    expect((await withQuery('insights/bottles', 'pageSize=500', 'grouped-owner')).status).toBe(400);
    const histories = await withQuery('insights/valuations', `ids=${created.id}`, 'grouped-owner');
    expect(Object.keys(await histories.json())).toEqual([created.id]);
    expect(await (await withQuery('insights/valuations', `ids=${created.id}`, 'someone-else')).json()).toEqual({});
    expect((await withQuery('insights/valuations', 'ids=not-a-uuid', 'grouped-owner')).status).toBe(400);
  });
  it('suggests a region from the referentiel for manual entry (#256)', async () => {
    const hint = async (query: string) => handle(new NextRequest(`http://localhost/api/embedded/bottles/region-hint?${query}`, { headers: { authorization: 'Bearer ' + await token('hint-owner') } }), { params: Promise.resolve({ path: ['bottles', 'region-hint'] }) });
    expect(await (await hint('nom=Vega%20Sicilia%20%C3%9Anico')).json()).toEqual({ region: 'RiberaDelDuero', source: 'vin' });
    expect(await (await hint('nom=Mon%20vin&appellation=Pauillac')).json()).toEqual({ region: 'Bordeaux', source: 'appellation' });
    expect(await (await hint('nom=Inconnu%20total')).json()).toEqual({ region: null, source: null });
    expect((await hint('appellation=Pauillac')).status).toBe(400);
    expect((await request('bottles/region-hint?nom=x')).status).toBe(401);
  });
  it('validates the market match decision (#254)', async () => {
    const created = await (await request('bottles', 'POST', bottle, 'match-owner')).json();
    expect((await request(`insights/bottles/${created.id}/market-match`, 'PUT', { wineVintageId: 'x', decision: 'confirmer' }, 'match-owner')).status).toBe(400);
    expect((await request(`insights/bottles/${created.id}/market-match`, 'PUT', { wineVintageId: '00000000-0000-4000-8000-000000000000', decision: 'peut-etre' }, 'match-owner')).status).toBe(400);
    // Aucun rapprochement proposé pour cette bouteille : la décision est refusée (page périmée).
    expect((await request(`insights/bottles/${created.id}/market-match`, 'PUT', { wineVintageId: '00000000-0000-4000-8000-000000000000', decision: 'confirmer' }, 'match-owner')).status).toBe(409);
    expect((await request(`insights/bottles/${created.id}/market-match`, 'PUT', { wineVintageId: '00000000-0000-4000-8000-000000000000', decision: 'confirmer' }, 'intruder')).status).toBe(404);
  });
  it('validates create, update and pagination using the Nest contract', async () => {
    expect((await request('bottles', 'POST', { ...bottle, quantite: -1 }, 'validator')).status).toBe(400);
    const response = await handle(new NextRequest('http://localhost/api/embedded/bottles?page=0', { headers: { authorization: 'Bearer ' + await token('validator') } }), { params: Promise.resolve({ path: ['bottles'] }) });
    expect(response.status).toBe(400);
  });
  it.each(['', 'image/png'])('rejects arbitrary upload bytes with MIME %s', async mime => {
    const form = new FormData(); form.set('image', new Blob(['not an image'], { type: mime }), 'photo.png');
    expect((await request('ocr/scan', 'POST', form, 'scanner')).status).toBe(400);
  });
  it('no longer saves a scanned bottle without user validation (scan-and-add removed, #209)', async () => {
    const form = new FormData(); form.set('image', new Blob(['x'], { type: 'image/png' }), 'photo.png');
    expect((await request('scan-and-add', 'POST', form, 'scanner')).status).toBe(404);
  });
  it('quotes a chosen cuvée by wine id, validated and authenticated (#209)', async () => {
    expect((await request('ocr/cote?wineId=vega-sicilia-unico&millesime=2010')).status).toBe(401);
    const handleQuery = async (query: string) => handle(new NextRequest('http://localhost/api/embedded/ocr/cote?' + query, { headers: { authorization: 'Bearer ' + await token('scanner') } }), { params: Promise.resolve({ path: ['ocr', 'cote'] }) });
    expect((await handleQuery('wineId=Vega%20Sicilia&millesime=2010')).status).toBe(400);
    expect((await handleQuery('wineId=vega-sicilia-unico&millesime=10')).status).toBe(400);
    expect((await handleQuery('wineId=vin-absent-du-referentiel&millesime=2010')).status).toBe(404);
    const quoted = await handleQuery('wineId=vega-sicilia-unico&millesime=2010&format=magnum');
    expect(quoted.status).toBe(200);
    expect(await quoted.json()).toMatchObject({ wineId: 'vega-sicilia-unico', format: 'magnum', formatFactor: 2 });
  });
  it('keeps the refreshed JWT in the HttpOnly cookie for browser profile updates', async () => {
    const registered = await request('auth/register', 'POST', { email: 'profile-owner@example.test', password: 'password-123', name: 'Avant', adultDeclaration: true });
    expect(registered.status).toBe(201);
    const { accessToken } = await registered.json();
    const profile = (headers: Record<string, string>, name: string) => handle(new NextRequest('http://localhost/api/embedded/auth/profile', {
      method: 'PATCH', headers: { ...headers, 'content-type': 'application/json' }, body: JSON.stringify({ name }),
    }), { params: Promise.resolve({ path: ['auth', 'profile'] }) });

    const viaCookie = await profile({ cookie: `pb_session=${accessToken}` }, 'Après');
    expect(viaCookie.status).toBe(200);
    expect(await viaCookie.json()).toEqual({ user: expect.objectContaining({ name: 'Après' }) });
    expect(viaCookie.headers.get('set-cookie')).toMatch(/pb_session=.+HttpOnly/i);

    // Client API explicite (Bearer) : le jeton frais lui est renvoyé, comme avant.
    expect(await (await profile({ authorization: `Bearer ${accessToken}` }, 'API')).json()).toHaveProperty('accessToken');
  });
  it('hides the embedded API when using an external backend', async () => {
    vi.stubEnv('BACKEND_ORIGIN', 'https://backend.example.test');
    expect(isEmbeddedBackend()).toBe(false);
    expect((await request('health')).status).toBe(404);
  });
  it.each([{ email: 'invalid' }, { password: 'a'.repeat(73) }, { name: 'a'.repeat(101) }])('validates registration %j', async invalid => {
    await expect(validateDto(RegisterDto, { email: 'valid@example.test', password: 'password12', name: 'Test', ...invalid })).rejects.toThrow();
  });
  it('bounds the real body size even without Content-Length', async () => {
    await expect(readBoundedBody(new Request('http://localhost', { method: 'POST', body: '123456' }), 5)).rejects.toThrow();
  });
  it('limits login by IP even when email changes', () => {
    for (let i = 0; i < 5; i++) limitEmbeddedRequest('test-limit', 'auth/login', 1000);
    expect(() => limitEmbeddedRequest('test-limit', 'auth/login', 1000)).toThrow();
    expect(() => limitEmbeddedRequest('test-limit', 'auth/login', 61001)).not.toThrow();
  });
  it('never exposes synthetic comparables outside tests', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    expect(await new LocalSnapshotSource().findComparables({ nom: 'Chateau Margaux', millesime: '2015' })).toEqual([]);
  });
});

describe('authenticated proxy client identity', () => {
  it('accepts a signed IP, rejects tampering, expiry and unsigned headers', () => {
    vi.stubEnv('AUTH_SECRET', randomBytes(32).toString('hex'));
    const headers = proxyClientHeaders('203.0.113.1', 'POST', '/api/auth/login', 100000);
    expect(verifiedProxyClientIp(headers, 'POST', '/api/auth/login', 100010)).toBe('203.0.113.1');
    expect(verifiedProxyClientIp({ ...headers, 'x-pb-client-ip': '203.0.113.2' }, 'POST', '/api/auth/login', 100010)).toBeUndefined();
    expect(verifiedProxyClientIp(headers, 'POST', '/api/auth/register', 100010)).toBeUndefined();
    expect(verifiedProxyClientIp(headers, 'POST', '/api/auth/login', 170000)).toBeUndefined();
    expect(verifiedProxyClientIp({ 'x-forwarded-for': '203.0.113.1' }, 'POST', '/api/auth/login')).toBeUndefined();
  });
});
