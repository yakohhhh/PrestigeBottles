import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { fakeSupabase } from '../database/testing/fake-supabase';
import { CATALOG_CATEGORIES } from './catalog.data';
import { CreateProductDto } from './dto/create-product.dto';
import { ProductsService, slugify } from './products.service';
import {
  CategoryRow,
  productFromRow,
  ProductRow,
  productToRow,
  sortCategoryRows,
  SupabaseProductsRepository,
} from './supabase-products.repository';

const PRODUCT: CreateProductDto = {
  name: 'Clos Test',
  description: 'Référence de test',
  price: 120,
  category: 'vins',
  subcategory: 'vins-rouges',
  brand: 'Domaine Test',
  volume: 750,
  alcoholPercentage: 13.5,
  vintage: '2019',
  region: 'Loire',
  stock: 4,
};

/** Catalogue de test (données de tests uniquement). */
const FIXTURES: CreateProductDto[] = [
  { ...PRODUCT, name: 'Château Pétrus', brand: 'Château Pétrus', price: 3200, vintage: '2018', region: 'Bordeaux', stock: 2 },
  { ...PRODUCT, name: 'Château Margaux', brand: 'Château Margaux', price: 890, compareAtPrice: 950, vintage: '2015', region: 'Bordeaux', stock: 3 },
  { ...PRODUCT, name: 'Montrachet Grand Cru', brand: 'Domaine Leflaive', subcategory: 'vins-blancs', price: 890, vintage: '2021', region: 'Bourgogne' },
  { ...PRODUCT, name: 'Hermitage La Chapelle', brand: 'Paul Jaboulet Aîné', price: 450, vintage: '2017', region: 'Rhone' },
  { ...PRODUCT, name: 'Côte-Rôtie La Turque', brand: 'E. Guigal', price: 380, vintage: '2019', region: 'Rhone' },
  { ...PRODUCT, name: 'Krug Grande Cuvée', brand: 'Krug', description: 'Assemblage de plus de cent vins.', category: 'champagnes', subcategory: 'champagnes-non-millesimes', price: 220, alcoholPercentage: 12, vintage: 'NV', region: 'Champagne' },
  { ...PRODUCT, name: 'Cristal', brand: 'Louis Roederer', category: 'champagnes', subcategory: 'champagnes-millesimes', price: 280, alcoholPercentage: 12, vintage: '2014', region: 'Champagne' },
  { ...PRODUCT, name: 'Sauternes Retiré', brand: 'Château Test', subcategory: 'vins-liquoreux', price: 60, vintage: '2009', region: 'Bordeaux', stock: 0, isActive: false },
];
const ACTIVE = FIXTURES.filter((product) => product.isActive !== false);

async function seeded(): Promise<ProductsService> {
  const service = new ProductsService();
  for (const product of FIXTURES) await service.createProduct(product);
  return service;
}

describe('ProductsService — catalogue de départ', () => {
  it('démarre vide : aucune référence de démonstration', async () => {
    const service = new ProductsService();
    expect(await service.listProducts({}, { includeInactive: true })).toEqual({ items: [], total: 0, page: 1, pageSize: 20, totalPages: 1 });
  });

  it('expose uniquement les vins et champagnes, comme le référentiel SQL', async () => {
    const categories = await new ProductsService().listCategories();
    expect(categories).toEqual(CATALOG_CATEGORIES);
    expect(categories.filter((category) => category.parentId === null).map((category) => category.slug)).toEqual(['vins', 'champagnes']);
    const vins = categories.find((category) => category.slug === 'vins');
    expect(categories.find((category) => category.slug === 'vins-rouges')?.parentId).toBe(vins?.id);
  });

  it('masque les références inactives du catalogue public', async () => {
    const service = await seeded();
    const { items, total } = await service.listProducts({ pageSize: 100 });
    expect(total).toBe(ACTIVE.length);
    expect(items.every((product) => product.isActive)).toBe(true);
    const inactive = (await service.listProducts({ pageSize: 100 }, { includeInactive: true })).items.find((product) => !product.isActive);
    expect(inactive).toBeDefined();
    expect(await service.getProduct(inactive!.slug)).toBeNull();
    expect((await service.getProduct(inactive!.id, { includeInactive: true }))?.id).toBe(inactive!.id);
  });
});

describe('ProductsService — pagination, filtres et tri', () => {
  it('pagine avec les métadonnées attendues', async () => {
    const service = await seeded();
    const first = await service.listProducts({ page: 1, pageSize: 5 });
    const second = await service.listProducts({ page: 2, pageSize: 5 });
    expect(first.items).toHaveLength(5);
    expect(first.total).toBe(ACTIVE.length);
    expect(first.totalPages).toBe(Math.ceil(ACTIVE.length / 5));
    expect(second.page).toBe(2);
    expect(second.items.map((product) => product.id)).not.toContain(first.items[0].id);
    expect((await service.listProducts({ page: 99, pageSize: 5 })).items).toEqual([]);
  });

  it('filtre par catégorie racine ou sous-catégorie', async () => {
    const service = await seeded();
    const champagnes = (await service.listProducts({ category: 'champagnes', pageSize: 100 })).items;
    expect(champagnes).toHaveLength(2);
    expect(champagnes.every((product) => product.category === 'champagnes')).toBe(true);
    const blancs = (await service.listProducts({ category: 'vins-blancs', pageSize: 100 })).items;
    expect(blancs.map((product) => product.name)).toEqual(['Montrachet Grand Cru']);
    expect((await service.listProducts({ category: 'inconnue' })).total).toBe(0);
    expect((await service.listProducts({ category: 'spiritueux' })).total).toBe(0);
  });

  it('filtre par prix, marque, région, millésime et disponibilité', async () => {
    const service = await seeded();
    const priced = (await service.listProducts({ priceMin: 300, priceMax: 500, pageSize: 100 })).items;
    expect(priced.map((product) => product.name).sort()).toEqual(['Côte-Rôtie La Turque', 'Hermitage La Chapelle']);
    expect((await service.listProducts({ brand: 'krug' })).items.map((product) => product.name)).toEqual(['Krug Grande Cuvée']);
    expect((await service.listProducts({ brand: 'chateau petrus' })).items.map((product) => product.name)).toEqual(['Château Pétrus']);
    expect((await service.listProducts({ region: 'Rhone', pageSize: 100 })).items.every((product) => product.region === 'Rhone')).toBe(true);
    expect((await service.listProducts({ vintage: 'NV', pageSize: 100 })).items.map((product) => product.vintage)).toEqual(['NV']);
    const created = await service.createProduct({ ...PRODUCT, stock: 0 });
    expect((await service.listProducts({ inStock: true, pageSize: 100 })).items.map((product) => product.id)).not.toContain(created.id);
    expect((await service.listProducts({ inStock: false, pageSize: 100 })).items.map((product) => product.id)).toContain(created.id);
  });

  it('cherche sans tenir compte des accents ni de la casse', async () => {
    const service = await seeded();
    expect((await service.listProducts({ search: 'CHATEAU MARGAUX' })).items.map((product) => product.name)).toEqual(['Château Margaux']);
    expect((await service.listProducts({ search: 'roederer' })).items.map((product) => product.name)).toEqual(['Cristal']);
    expect((await service.listProducts({ search: 'cent vins' })).items.map((product) => product.name)).toEqual(['Krug Grande Cuvée']);
  });

  it('rejette une fourchette de prix inversée', async () => {
    await expect(new ProductsService().listProducts({ priceMin: 500, priceMax: 100 })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('trie par prix, nom ou millésime', async () => {
    const service = await seeded();
    const prices = (await service.listProducts({ sortBy: 'price', sortOrder: 'asc', pageSize: 100 })).items.map((product) => product.price);
    expect(prices).toEqual([...prices].sort((a, b) => a - b));
    const names = (await service.listProducts({ sortBy: 'name', sortOrder: 'asc', pageSize: 100 })).items.map((product) => product.name);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, 'fr')));
    const vintages = (await service.listProducts({ sortBy: 'vintage', sortOrder: 'desc', pageSize: 100 })).items.map((product) => product.vintage);
    expect(vintages[0]).toBe('NV');
    expect(vintages.filter((vintage) => vintage !== 'NV')).toEqual(
      vintages.filter((vintage) => vintage !== 'NV').sort((a, b) => Number(b) - Number(a)),
    );
  });

  it('place les nouveautés en premier par défaut', async () => {
    const service = await seeded();
    // Horodatage distinct de la dernière référence du jeu de test.
    await new Promise((resolve) => setTimeout(resolve, 5));
    const created = await service.createProduct(PRODUCT);
    expect((await service.listProducts({})).items[0].id).toBe(created.id);
  });
});

describe('ProductsService — CRUD', () => {
  it('crée une référence avec un slug généré et la relit par slug ou par id', async () => {
    const service = new ProductsService();
    const created = await service.createProduct(PRODUCT);
    expect(created.slug).toBe('clos-test-2019');
    expect(created.isActive).toBe(true);
    expect(created.images).toEqual([]);
    expect(await service.getProduct('clos-test-2019')).toEqual(created);
    expect(await service.getProduct(created.id)).toEqual(created);
  });

  it('suffixe un slug généré déjà pris et refuse un slug explicite en double', async () => {
    const service = new ProductsService();
    await service.createProduct(PRODUCT);
    expect((await service.createProduct(PRODUCT)).slug).toBe('clos-test-2019-2');
    await expect(service.createProduct({ ...PRODUCT, slug: 'clos-test-2019' })).rejects.toBeInstanceOf(ConflictException);
  });

  it('valide la catégorie, la sous-catégorie et le prix barré', async () => {
    const service = new ProductsService();
    await expect(service.createProduct({ ...PRODUCT, category: 'inconnue' })).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.createProduct({ ...PRODUCT, category: 'vins-rouges' })).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.createProduct({ ...PRODUCT, category: 'champagnes', subcategory: 'vins-rouges' })).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.createProduct({ ...PRODUCT, compareAtPrice: 120 })).rejects.toBeInstanceOf(BadRequestException);
    expect((await service.createProduct({ ...PRODUCT, compareAtPrice: 150 })).compareAtPrice).toBe(150);
  });

  it('met à jour partiellement et date la modification', async () => {
    const service = new ProductsService();
    const created = await service.createProduct({ ...PRODUCT, compareAtPrice: 150 });
    const updated = await service.updateProduct(created.id, { price: 99, stock: 1 });
    expect(updated).toMatchObject({ price: 99, stock: 1, name: PRODUCT.name, slug: created.slug });
    expect(updated.createdAt).toBe(created.createdAt);
    expect(updated.updatedAt > created.updatedAt).toBe(true);
  });

  it('retire un champ facultatif avec null mais refuse null sur un champ requis', async () => {
    const service = new ProductsService();
    const created = await service.createProduct({ ...PRODUCT, compareAtPrice: 150 });
    const cleared = await service.updateProduct(created.id, { compareAtPrice: null, subcategory: null } as never);
    expect(cleared.compareAtPrice).toBeUndefined();
    expect(cleared.subcategory).toBeUndefined();
    await expect(service.updateProduct(created.id, { name: null } as never)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('refuse une mise à jour incohérente ou un slug déjà pris', async () => {
    const service = new ProductsService();
    const other = await service.createProduct({ ...PRODUCT, name: 'Autre Cuvée' });
    const created = await service.createProduct(PRODUCT);
    await expect(service.updateProduct(created.id, { category: 'champagnes' })).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.updateProduct(created.id, { slug: other.slug })).rejects.toBeInstanceOf(ConflictException);
    await expect(service.updateProduct(created.id, { price: 200, compareAtPrice: 150 })).rejects.toBeInstanceOf(BadRequestException);
    expect(await service.getProduct(created.id)).toEqual(created);
  });

  it('désactive puis supprime une référence', async () => {
    const service = new ProductsService();
    const created = await service.createProduct(PRODUCT);
    await service.updateProduct(created.id, { isActive: false });
    expect(await service.getProduct(created.slug)).toBeNull();
    await service.deleteProduct(created.id);
    expect(await service.getProduct(created.id, { includeInactive: true })).toBeNull();
    await expect(service.deleteProduct(created.id)).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.updateProduct(created.id, { price: 80 })).rejects.toBeInstanceOf(NotFoundException);
  });

  it('ne laisse pas modifier une référence par une copie renvoyée', async () => {
    const service = new ProductsService();
    const created = await service.createProduct({ ...PRODUCT, images: ['/assets/test.jpg'] });
    created.images.push('/assets/autre.jpg');
    created.price = 1;
    expect(await service.getProduct(created.id)).toMatchObject({ price: PRODUCT.price, images: ['/assets/test.jpg'] });
  });
});

describe('ProductsService — périmètre du site (vins & champagnes, 50 € minimum)', () => {
  it.each([
    ['un prix sous 50 €', { price: 49.99 }, /50 €/],
    ['une catégorie spiritueux', { category: 'spiritueux', subcategory: undefined }, /vins et des champagnes/],
    ['un degré de spiritueux', { alcoholPercentage: 40 }, /22 % vol/],
    ['un libellé de spiritueux', { name: 'Cognac XO Hors d’Âge' }, /spiritueux/],
    ['une contenance hors bornes', { volume: 100 }, /187/],
  ])('refuse %s avec un message explicite', async (_label, overrides, message) => {
    const error = await new ProductsService().createProduct({ ...PRODUCT, ...overrides } as CreateProductDto).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(BadRequestException);
    expect((error as BadRequestException).message).toMatch(message);
  });

  it('refuse aussi un passage sous le seuil en mise à jour', async () => {
    const service = new ProductsService();
    const created = await service.createProduct(PRODUCT);
    await expect(service.updateProduct(created.id, { price: 30 })).rejects.toThrow(/50 €/);
    expect((await service.updateProduct(created.id, { price: 50 })).price).toBe(50);
  });
});

describe('recherche par slug', () => {
  it('trouve un slug qui a la forme d’un UUID', async () => {
    const service = new ProductsService();
    const slug = '123e4567-e89b-42d3-a456-426614174000';
    await service.createProduct({ ...PRODUCT, slug });
    expect((await service.getProduct(slug))?.slug).toBe(slug);
  });
});

describe('slugify', () => {
  it('normalise accents, apostrophes et séparateurs', () => {
    expect(slugify("Château d'Yquem 2015")).toBe('chateau-d-yquem-2015');
    expect(slugify('  Côte-Rôtie — La Turque  ')).toBe('cote-rotie-la-turque');
  });
});

// ─── Dépôt Supabase (client simulé) ──────────────────────────────────────────

const PRODUCT_ID = '7d0f3b9a-2c4e-4f61-9a8b-1c2d3e4f5a6b';
const ROW: ProductRow = {
  id: PRODUCT_ID,
  name: 'Château Margaux',
  slug: 'chateau-margaux-2015',
  description: 'Premier grand cru classé.',
  price: '890.00',
  compare_at_price: null,
  images: ['https://images.example/margaux.jpg'],
  category: 'vins',
  subcategory: 'vins-rouges',
  brand: 'Château Margaux',
  volume: 750,
  alcohol_percentage: '13.5',
  vintage: '2015',
  region: 'Bordeaux',
  stock: 3,
  is_active: true,
  wine_vintage_id: null,
  created_at: '2026-10-18T08:00:00.123456+00:00',
  updated_at: '2026-10-18T09:00:00+00:00',
};
const CATEGORY_ROWS: CategoryRow[] = CATALOG_CATEGORIES.map((category, index) => ({
  id: category.id, name: category.name, slug: category.slug, image: null, parent_id: category.parentId, position: index,
})).reverse();

describe('products ↔ Product', () => {
  it('convertit numeric, null et dates vers le format de l’API', () => {
    const product = productFromRow(ROW);
    expect(product).toEqual({
      id: PRODUCT_ID, name: 'Château Margaux', slug: 'chateau-margaux-2015', description: 'Premier grand cru classé.',
      price: 890, images: ['https://images.example/margaux.jpg'], category: 'vins', subcategory: 'vins-rouges',
      brand: 'Château Margaux', volume: 750, alcoholPercentage: 13.5, vintage: '2015', region: 'Bordeaux', stock: 3,
      isActive: true, createdAt: '2026-10-18T08:00:00.123Z', updatedAt: '2026-10-18T09:00:00.000Z',
    });
    expect(product).not.toHaveProperty('compareAtPrice');
    expect(productToRow(product)).toMatchObject({ compare_at_price: null, alcohol_percentage: 13.5, is_active: true });
    expect(productToRow(product)).not.toHaveProperty('created_at');
  });

  it('range les catégories comme le référentiel (racine puis ses enfants)', () => {
    expect(sortCategoryRows(CATEGORY_ROWS).map((row) => row.slug)).toEqual(CATALOG_CATEGORIES.map((category) => category.slug));
  });
});

describe('SupabaseProductsRepository', () => {
  it('pousse filtres, recherche sans accents, tri et pagination dans la requête', async () => {
    const { db, queries } = fakeSupabase([{ data: CATEGORY_ROWS }, { data: [ROW], count: 41 }]);
    const service = new ProductsService(new SupabaseProductsRepository(db));
    const page = await service.listProducts({
      category: 'vins-rouges', search: 'chateau', brand: 'Château Margaux', priceMin: 100, priceMax: 1000,
      inStock: true, sortBy: 'price', sortOrder: 'asc', page: 3, pageSize: 20,
    });

    expect(page).toMatchObject({ total: 41, page: 3, pageSize: 20, totalPages: 3 });
    expect(page.items[0].price).toBe(890);
    const list = queries[1];
    expect(list.table).toBe('products');
    expect(list.call('select')).toEqual(['*', { count: 'exact', head: false }]);
    expect(list.has('eq', 'is_active', true)).toBe(true);
    expect(list.has('eq', 'subcategory', 'vins-rouges')).toBe(true);
    expect(list.has('gte', 'price', 100) && list.has('lte', 'price', 1000) && list.has('gt', 'stock', 0)).toBe(true);
    const search = String(list.call('or')?.[0]);
    expect(search).toContain('name.imatch."[cçCÇ]h[aàáâãäåAÀÁÂÃÄÅ]t');
    expect(search).toContain('description.imatch.');
    expect(list.call('filter')?.slice(0, 2)).toEqual(['brand', 'imatch']);
    expect(list.all('order')).toEqual([['price', { ascending: true }], ['slug', { ascending: true }]]);
    expect(list.call('range')).toEqual([40, 59]);
  });

  it('compte sans lignes quand la page dépasse la fin (416)', async () => {
    const { db, queries } = fakeSupabase([
      { data: null, error: { code: 'PGRST103', message: 'Requested range not satisfiable' } },
      { data: null, count: 12 },
    ]);
    const page = await new ProductsService(new SupabaseProductsRepository(db)).listProducts({ page: 9 });
    expect(page).toEqual({ items: [], total: 12, page: 9, pageSize: 20, totalPages: 1 });
    expect(queries[1].call('select')).toEqual(['*', { count: 'exact', head: true }]);
  });

  it('traduit un slug déjà pris en 409', async () => {
    const { db } = fakeSupabase([
      { data: CATEGORY_ROWS },
      { data: null },
      { data: null, error: { code: '23505', message: 'duplicate key value violates unique constraint "products_slug_key"' } },
    ]);
    await expect(new ProductsService(new SupabaseProductsRepository(db)).createProduct({ ...PRODUCT, slug: 'clos-test' }))
      .rejects.toThrow('Le slug clos-test est déjà utilisé');
  });

  it('génère un slug libre à partir des slugs existants', async () => {
    const { db, queries } = fakeSupabase((query) => {
      if (query.table === 'categories') return { data: CATEGORY_ROWS };
      if (query.call('select')?.[0] === 'slug') return { data: [{ slug: 'clos-test-2019' }, { slug: 'clos-test-2019-2' }] };
      return { data: { ...ROW, ...(query.call('insert')?.[0] as object), created_at: ROW.created_at, updated_at: ROW.updated_at } };
    });
    const created = await new ProductsService(new SupabaseProductsRepository(db)).createProduct(PRODUCT);
    expect(created.slug).toBe('clos-test-2019-3');
    const lookup = queries.find((query) => query.call('select')?.[0] === 'slug')!;
    expect(lookup.call('filter')).toEqual(['slug', 'match', '^(clos-test-2019|clos-test-2019-[0-9]+)$']);
  });

  it('ne requête pas la base pour un identifiant qui n’est pas un UUID', async () => {
    const { db, queries } = fakeSupabase([{ data: null }]);
    expect(await new ProductsService(new SupabaseProductsRepository(db)).getProduct('chateau-inconnu')).toBeNull();
    expect(queries).toHaveLength(1);
    expect(queries[0].has('eq', 'slug', 'chateau-inconnu')).toBe(true);
  });
});
