import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { SEED_PRODUCTS } from './catalog.data';
import { CreateProductDto } from './dto/create-product.dto';
import { ProductsService, slugify } from './products.service';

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

const ACTIVE_SEEDS = SEED_PRODUCTS.filter((product) => product.isActive !== false);

describe('ProductsService — catalogue initial', () => {
  it('charge les références avec des slugs uniques', () => {
    const service = new ProductsService();
    const { items, total } = service.listProducts({ pageSize: 100 }, { includeInactive: true });
    expect(total).toBe(SEED_PRODUCTS.length);
    expect(new Set(items.map((product) => product.slug)).size).toBe(items.length);
    expect(items.find((product) => product.name === 'Château Pétrus')?.slug).toBe('chateau-petrus-2018');
  });

  it('garde les mêmes identifiants d’un démarrage ou d’une instance à l’autre', () => {
    const ids = (service: ProductsService) => service.listProducts({ pageSize: 100 }, { includeInactive: true }).items.map((p) => [p.slug, p.id]);
    expect(ids(new ProductsService())).toEqual(ids(new ProductsService()));
    const petrus = new ProductsService().getProduct('chateau-petrus-2018');
    expect(petrus?.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(new ProductsService().getProduct(petrus!.id)?.slug).toBe('chateau-petrus-2018');
  });

  it('expose les catégories racines et leurs sous-catégories', () => {
    const categories = new ProductsService().listCategories();
    const vins = categories.find((category) => category.slug === 'vins');
    expect(vins?.parentId).toBeNull();
    expect(categories.find((category) => category.slug === 'vins-rouges')?.parentId).toBe(vins?.id);
  });

  it('masque les références inactives du catalogue public', () => {
    const service = new ProductsService();
    const { items, total } = service.listProducts({ pageSize: 100 });
    expect(total).toBe(ACTIVE_SEEDS.length);
    expect(items.every((product) => product.isActive)).toBe(true);
    const inactive = service.listProducts({ pageSize: 100 }, { includeInactive: true }).items.find((product) => !product.isActive);
    expect(inactive).toBeDefined();
    expect(service.getProduct(inactive!.slug)).toBeNull();
    expect(service.getProduct(inactive!.id, { includeInactive: true })?.id).toBe(inactive!.id);
  });
});

describe('ProductsService — pagination, filtres et tri', () => {
  it('pagine avec les métadonnées attendues', () => {
    const service = new ProductsService();
    const first = service.listProducts({ page: 1, pageSize: 5 });
    const second = service.listProducts({ page: 2, pageSize: 5 });
    expect(first.items).toHaveLength(5);
    expect(first.total).toBe(ACTIVE_SEEDS.length);
    expect(first.totalPages).toBe(Math.ceil(ACTIVE_SEEDS.length / 5));
    expect(second.page).toBe(2);
    expect(second.items.map((product) => product.id)).not.toContain(first.items[0].id);
    expect(service.listProducts({ page: 99, pageSize: 5 }).items).toEqual([]);
  });

  it('filtre par catégorie racine ou sous-catégorie', () => {
    const service = new ProductsService();
    const champagnes = service.listProducts({ category: 'champagnes', pageSize: 100 }).items;
    expect(champagnes.length).toBeGreaterThan(0);
    expect(champagnes.every((product) => product.category === 'champagnes')).toBe(true);
    const blancs = service.listProducts({ category: 'vins-blancs', pageSize: 100 }).items;
    expect(blancs.map((product) => product.name)).toEqual(['Montrachet Grand Cru']);
    expect(service.listProducts({ category: 'inconnue' }).total).toBe(0);
  });

  it('filtre par prix, marque, région, millésime et disponibilité', () => {
    const service = new ProductsService();
    const priced = service.listProducts({ priceMin: 300, priceMax: 500, pageSize: 100 }).items;
    expect(priced.length).toBeGreaterThan(0);
    expect(priced.every((product) => product.price >= 300 && product.price <= 500)).toBe(true);
    expect(service.listProducts({ brand: 'krug' }).items.map((product) => product.name)).toEqual(['Krug Grande Cuvée']);
    expect(service.listProducts({ region: 'Rhone', pageSize: 100 }).items.every((product) => product.region === 'Rhone')).toBe(true);
    expect(service.listProducts({ vintage: 'NV', pageSize: 100 }).items.every((product) => product.vintage === 'NV')).toBe(true);
    const created = service.createProduct({ ...PRODUCT, stock: 0 });
    expect(service.listProducts({ inStock: true, pageSize: 100 }).items.map((product) => product.id)).not.toContain(created.id);
    expect(service.listProducts({ inStock: false, pageSize: 100 }).items.map((product) => product.id)).toContain(created.id);
  });

  it('cherche sans tenir compte des accents ni de la casse', () => {
    const service = new ProductsService();
    expect(service.listProducts({ search: 'CHATEAU MARGAUX' }).items.map((product) => product.name)).toEqual(['Château Margaux']);
    expect(service.listProducts({ search: 'roederer' }).items.map((product) => product.name)).toEqual(['Cristal']);
  });

  it('rejette une fourchette de prix inversée', () => {
    expect(() => new ProductsService().listProducts({ priceMin: 500, priceMax: 100 })).toThrow(BadRequestException);
  });

  it('trie par prix, nom ou millésime', () => {
    const service = new ProductsService();
    const prices = service.listProducts({ sortBy: 'price', sortOrder: 'asc', pageSize: 100 }).items.map((product) => product.price);
    expect(prices).toEqual([...prices].sort((a, b) => a - b));
    const names = service.listProducts({ sortBy: 'name', sortOrder: 'asc', pageSize: 100 }).items.map((product) => product.name);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, 'fr')));
    const vintages = service.listProducts({ sortBy: 'vintage', sortOrder: 'desc', pageSize: 100 }).items.map((product) => product.vintage);
    expect(vintages[0]).toBe('NV');
    expect(vintages.filter((vintage) => vintage !== 'NV')).toEqual(
      vintages.filter((vintage) => vintage !== 'NV').sort((a, b) => Number(b) - Number(a)),
    );
  });

  it('place les nouveautés en premier par défaut', () => {
    const service = new ProductsService();
    const created = service.createProduct(PRODUCT);
    expect(service.listProducts({}).items[0].id).toBe(created.id);
  });
});

describe('ProductsService — CRUD', () => {
  it('crée une référence avec un slug généré et la relit par slug ou par id', () => {
    const service = new ProductsService();
    const created = service.createProduct(PRODUCT);
    expect(created.slug).toBe('clos-test-2019');
    expect(created.isActive).toBe(true);
    expect(created.images).toEqual([]);
    expect(service.getProduct('clos-test-2019')).toEqual(created);
    expect(service.getProduct(created.id)).toEqual(created);
  });

  it('suffixe un slug généré déjà pris et refuse un slug explicite en double', () => {
    const service = new ProductsService();
    service.createProduct(PRODUCT);
    expect(service.createProduct(PRODUCT).slug).toBe('clos-test-2019-2');
    expect(() => service.createProduct({ ...PRODUCT, slug: 'clos-test-2019' })).toThrow(ConflictException);
  });

  it('valide la catégorie, la sous-catégorie et le prix barré', () => {
    const service = new ProductsService();
    expect(() => service.createProduct({ ...PRODUCT, category: 'inconnue' })).toThrow(BadRequestException);
    expect(() => service.createProduct({ ...PRODUCT, category: 'vins-rouges' })).toThrow(BadRequestException);
    expect(() => service.createProduct({ ...PRODUCT, category: 'champagnes', subcategory: 'vins-rouges' })).toThrow(BadRequestException);
    expect(() => service.createProduct({ ...PRODUCT, compareAtPrice: 120 })).toThrow(BadRequestException);
    expect(service.createProduct({ ...PRODUCT, compareAtPrice: 150 }).compareAtPrice).toBe(150);
  });

  it('met à jour partiellement et date la modification', () => {
    const service = new ProductsService();
    const created = service.createProduct({ ...PRODUCT, compareAtPrice: 150 });
    const updated = service.updateProduct(created.id, { price: 99, stock: 1 });
    expect(updated).toMatchObject({ price: 99, stock: 1, name: PRODUCT.name, slug: created.slug });
    expect(updated.createdAt).toBe(created.createdAt);
    expect(updated.updatedAt > created.updatedAt).toBe(true);
  });

  it('retire un champ facultatif avec null mais refuse null sur un champ requis', () => {
    const service = new ProductsService();
    const created = service.createProduct({ ...PRODUCT, compareAtPrice: 150 });
    const cleared = service.updateProduct(created.id, { compareAtPrice: null, subcategory: null } as never);
    expect(cleared.compareAtPrice).toBeUndefined();
    expect(cleared.subcategory).toBeUndefined();
    expect(() => service.updateProduct(created.id, { name: null } as never)).toThrow(BadRequestException);
  });

  it('refuse une mise à jour incohérente ou un slug déjà pris', () => {
    const service = new ProductsService();
    const created = service.createProduct(PRODUCT);
    expect(() => service.updateProduct(created.id, { category: 'champagnes' })).toThrow(BadRequestException);
    expect(() => service.updateProduct(created.id, { slug: 'chateau-petrus-2018' })).toThrow(ConflictException);
    expect(() => service.updateProduct(created.id, { price: 200, compareAtPrice: 150 })).toThrow(BadRequestException);
    expect(service.getProduct(created.id)).toEqual(created);
  });

  it('désactive puis supprime une référence', () => {
    const service = new ProductsService();
    const created = service.createProduct(PRODUCT);
    service.updateProduct(created.id, { isActive: false });
    expect(service.getProduct(created.slug)).toBeNull();
    service.deleteProduct(created.id);
    expect(service.getProduct(created.id, { includeInactive: true })).toBeNull();
    expect(() => service.deleteProduct(created.id)).toThrow(NotFoundException);
    expect(() => service.updateProduct(created.id, { price: 1 })).toThrow(NotFoundException);
  });

  it('ne laisse pas modifier une référence par une copie renvoyée', () => {
    const service = new ProductsService();
    const created = service.createProduct({ ...PRODUCT, images: ['/assets/test.jpg'] });
    created.images.push('/assets/autre.jpg');
    created.price = 1;
    expect(service.getProduct(created.id)).toMatchObject({ price: PRODUCT.price, images: ['/assets/test.jpg'] });
  });
});

describe('recherche par slug', () => {
  it('trouve un slug qui a la forme d’un UUID', () => {
    const service = new ProductsService();
    const slug = '123e4567-e89b-42d3-a456-426614174000';
    service.createProduct({ ...PRODUCT, slug });
    expect(service.getProduct(slug)?.slug).toBe(slug);
  });
});

describe('slugify', () => {
  it('normalise accents, apostrophes et séparateurs', () => {
    expect(slugify("Château d'Yquem 2015")).toBe('chateau-d-yquem-2015');
    expect(slugify('  Côte-Rôtie — La Turque  ')).toBe('cote-rotie-la-turque');
  });
});
