// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { SignJWT } from 'jose';
import { GET as handle } from '@/app/api/embedded/[...path]/route';

/** Annonces entre membres servies par le backend embarqué (Vercel) : mêmes règles que NestJS. */
beforeEach(() => { vi.stubEnv('EMBEDDED_BACKEND', '1'); vi.stubEnv('BACKEND_ORIGIN', ''); vi.stubEnv('BACKEND_INTERNAL_URL', ''); });
afterEach(() => vi.unstubAllEnvs());

async function token(id: string, role: 'user' | 'admin') {
  return new SignJWT({ email: `${id}@example.test`, name: id, role }).setSubject(id).setIssuedAt().setExpirationTime('1h')
    .setProtectedHeader({ alg: 'HS256' }).sign(new TextEncoder().encode(process.env.AUTH_SECRET || 'prestige-bottles-dev-secret-change-me'));
}

async function request(path: string, { method = 'GET', body, as }: { method?: string; body?: unknown; as?: { id: string; role?: 'user' | 'admin' } } = {}) {
  const headers = new Headers();
  if (as) headers.set('authorization', `Bearer ${await token(as.id, as.role ?? 'user')}`);
  if (body !== undefined) headers.set('content-type', 'application/json');
  const [pathname] = path.split('?');
  return handle(
    new NextRequest(`http://localhost/api/embedded/${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }),
    { params: Promise.resolve({ path: pathname.split('/') }) },
  );
}

const seller = { id: 'listing-seller' };
const stranger = { id: 'listing-stranger' };
const admin = { id: 'listing-admin', role: 'admin' as const };
const listing = { title: 'Château Montrose', vintage: '2010', region: 'Bordeaux', wineType: 'vin_rouge', priceEur: 240 };

describe('annonces — mode embarqué', () => {
  it('exige une session pour publier et applique le périmètre du site', async () => {
    expect((await request('listings', { method: 'POST', body: listing })).status).toBe(401);
    expect((await request('listings', { method: 'POST', body: { ...listing, priceEur: 30 }, as: seller })).status).toBe(400);
    expect((await request('listings', { method: 'POST', body: { ...listing, wineType: 'whisky' }, as: seller })).status).toBe(400);
    expect((await request('listings', { method: 'POST', body: { ...listing, status: 'vendue' }, as: seller })).status).toBe(400);
  });

  it('suit le cycle brouillon → active → vendue', async () => {
    const created = await request('listings', { method: 'POST', body: listing, as: seller });
    expect(created.status).toBe(201);
    const draft = await created.json();
    expect(draft).toMatchObject({ status: 'brouillon', sellerId: seller.id });

    // Brouillon : invisible du public et des autres membres, visible du vendeur.
    expect((await request(`listings/${draft.id}`)).status).toBe(404);
    expect((await request(`listings/${draft.id}`, { as: stranger })).status).toBe(404);
    expect((await request(`listings/${draft.id}`, { as: seller })).status).toBe(200);
    const mine = await (await request('listings/mine', { as: seller })).json();
    expect(mine.items.map((item: { id: string }) => item.id)).toContain(draft.id);

    expect((await request(`listings/${draft.id}`, { method: 'PATCH', body: { status: 'active' }, as: stranger })).status).toBe(404);
    const published = await request(`listings/${draft.id}`, { method: 'PATCH', body: { status: 'active' }, as: seller });
    expect(published.status).toBe(200);

    const publicPage = await (await request('listings?search=montrose')).json();
    expect(publicPage.items.map((item: { id: string }) => item.id)).toContain(draft.id);
    expect(publicPage.items[0]).not.toHaveProperty('sellerId');

    expect((await request(`listings/${draft.id}/mark-sold`, { method: 'POST', body: { soldPriceEur: 230 }, as: seller })).status).toBe(403);
    const sold = await request(`listings/${draft.id}/mark-sold`, { method: 'POST', body: { soldPriceEur: 230 }, as: admin });
    expect(sold.status).toBe(200);
    expect(await sold.json()).toMatchObject({ status: 'vendue', soldPriceEur: 230 });

    expect((await request(`listings/${draft.id}`, { method: 'PATCH', body: { priceEur: 260 }, as: seller })).status).toBe(409);
    expect((await request(`listings/${draft.id}`, { method: 'DELETE', as: seller })).status).toBe(409);
  });

  it('valide identifiants et requêtes', async () => {
    expect((await request('listings/pas-un-uuid')).status).toBe(400);
    expect((await request('listings?pageSize=500')).status).toBe(400);
    expect((await request('listings?status=brouillon')).status).toBe(400);
    expect((await request('listings/mine')).status).toBe(401);
  });
});
