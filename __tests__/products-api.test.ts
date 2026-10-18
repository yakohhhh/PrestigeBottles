// @vitest-environment node
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { SignJWT } from 'jose';
import { GET as handle } from '@/app/api/embedded/[...path]/route';

/** Catalogue produits (#26) servi par le backend embarqué (Vercel) : mêmes règles que NestJS. */
beforeEach(() => { vi.stubEnv('EMBEDDED_BACKEND', '1'); vi.stubEnv('BACKEND_ORIGIN', ''); vi.stubEnv('BACKEND_INTERNAL_URL', ''); });
afterEach(() => vi.unstubAllEnvs());

async function token(id: string, role: 'user' | 'admin') {
  return new SignJWT({ email: `${id}@example.test`, name: id, role }).setSubject(id).setIssuedAt().setExpirationTime('1h')
    .setProtectedHeader({ alg: 'HS256' }).sign(new TextEncoder().encode(process.env.AUTH_SECRET || 'prestige-bottles-dev-secret-change-me'));
}

async function request(path: string, { method = 'GET', body, role }: { method?: string; body?: unknown; role?: 'user' | 'admin' } = {}) {
  const headers = new Headers();
  if (role) headers.set('authorization', `Bearer ${await token(`products-${role}`, role)}`);
  if (body !== undefined) headers.set('content-type', 'application/json');
  const [pathname] = path.split('?');
  return handle(
    new NextRequest(`http://localhost/api/embedded/${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }),
    { params: Promise.resolve({ path: pathname.split('/') }) },
  );
}

const product = {
  name: 'Cuvée API', description: 'Créée par le test', price: 80, category: 'vins', subcategory: 'vins-blancs',
  brand: 'Domaine API', volume: 750, alcoholPercentage: 12.5, vintage: '2022', region: 'Alsace', stock: 5,
};

/** Références créées par le test : le catalogue démarre vide (aucune donnée de démonstration). */
const fixtures = [
  { ...product, name: 'Château Margaux', brand: 'Château Margaux', category: 'vins', subcategory: 'vins-rouges', price: 890, vintage: '2015', region: 'Bordeaux' },
  { ...product, name: 'Krug Grande Cuvée', brand: 'Krug', category: 'champagnes', subcategory: 'champagnes-non-millesimes', price: 220, vintage: 'NV', region: 'Champagne' },
  { ...product, name: 'Cristal', brand: 'Louis Roederer', category: 'champagnes', subcategory: 'champagnes-millesimes', price: 280, vintage: '2014', region: 'Champagne' },
  { ...product, name: 'Dom Pérignon', brand: 'Dom Pérignon', category: 'champagnes', subcategory: 'champagnes-millesimes', price: 185, vintage: '2013', region: 'Champagne' },
];

beforeAll(async () => {
  vi.stubEnv('EMBEDDED_BACKEND', '1');
  for (const fixture of fixtures) {
    const response = await request('products', { method: 'POST', body: fixture, role: 'admin' });
    // Le singleton embarqué peut déjà les contenir (autre fichier du même processus).
    expect([201, 409]).toContain(response.status);
  }
  vi.unstubAllEnvs();
});

describe('catalogue produits — mode embarqué', () => {
  it('liste le catalogue sans session, filtré et paginé', async () => {
    const response = await request('products?category=champagnes&priceMax=250&sortBy=price&sortOrder=asc&pageSize=2');
    expect(response.status).toBe(200);
    const page = await response.json();
    expect(page).toMatchObject({ page: 1, pageSize: 2 });
    expect(page.items.length).toBeGreaterThan(0);
    for (const item of page.items) {
      expect(item.category).toBe('champagnes');
      expect(item.price).toBeLessThanOrEqual(250);
    }
    expect(page.items.map((item: { name: string }) => item.name)).toEqual(['Dom Pérignon', 'Krug Grande Cuvée']);
    const categories = await (await request('categories')).json();
    expect(categories.filter((category: { parentId: string | null }) => category.parentId === null).map((category: { slug: string }) => category.slug))
      .toEqual(['vins', 'champagnes']);
  });

  it('valide les paramètres de requête', async () => {
    expect((await request('products?pageSize=500')).status).toBe(400);
    expect((await request('products?sortBy=hack')).status).toBe(400);
    expect((await request('products?priceMin=500&priceMax=100')).status).toBe(400);
  });

  it('sert une fiche par slug et masque les références inexistantes', async () => {
    const response = await request('products/chateau-margaux-2015');
    expect(response.status).toBe(200);
    expect((await response.json()).name).toBe('Château Margaux');
    expect((await request('products/inconnu-1999')).status).toBe(404);
  });

  it("réserve l'écriture aux administrateurs", async () => {
    expect((await request('products', { method: 'POST', body: product })).status).toBe(401);
    expect((await request('products', { method: 'POST', body: product, role: 'user' })).status).toBe(403);
    expect((await request('admin/products', { role: 'user' })).status).toBe(403);
  });

  it('crée, modifie, désactive et supprime une référence', async () => {
    const created = await request('products', { method: 'POST', body: product, role: 'admin' });
    expect(created.status).toBe(201);
    const saved = await created.json();
    expect(saved.slug).toBe('cuvee-api-2022');

    expect((await request('products', { method: 'POST', body: { ...product, slug: saved.slug }, role: 'admin' })).status).toBe(409);
    expect((await request('products', { method: 'POST', body: { ...product, stock: -1 }, role: 'admin' })).status).toBe(400);
    expect((await request('products', { method: 'POST', body: { ...product, id: 'force' }, role: 'admin' })).status).toBe(400);
    // Périmètre du site : 50 € minimum, vins et champagnes, 22 % vol. maximum.
    expect((await request('products', { method: 'POST', body: { ...product, price: 42 }, role: 'admin' })).status).toBe(400);
    expect((await request('products', { method: 'POST', body: { ...product, category: 'spiritueux', subcategory: undefined }, role: 'admin' })).status).toBe(400);
    expect((await request('products', { method: 'POST', body: { ...product, alcoholPercentage: 40 }, role: 'admin' })).status).toBe(400);

    const updated = await request(`products/${saved.id}`, { method: 'PUT', body: { price: 75, isActive: false }, role: 'admin' });
    expect(updated.status).toBe(200);
    expect(await updated.json()).toMatchObject({ price: 75, isActive: false });
    expect((await request(`products/${saved.slug}`)).status).toBe(404);
    const adminList = await (await request('admin/products?search=cuvee%20api', { role: 'admin' })).json();
    expect(adminList.items.map((item: { id: string }) => item.id)).toContain(saved.id);

    expect((await request(`products/${saved.id}`, { method: 'PUT', body: { price: 75 }, role: 'user' })).status).toBe(403);
    expect((await request('products/pas-un-uuid', { method: 'DELETE', role: 'admin' })).status).toBe(400);
    expect((await request(`products/${saved.id}`, { method: 'DELETE', role: 'admin' })).status).toBe(200);
    expect((await request(`products/${saved.id}`, { method: 'DELETE', role: 'admin' })).status).toBe(404);
  });
});
