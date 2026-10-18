import { ConflictException } from '@nestjs/common';
import { databaseConfigured } from '../database/supabase-admin';
import { foldText, toPage } from '../database/postgrest';
import { Region } from '../shared/types';
import { CATALOG_CATEGORIES } from './catalog.data';
import { ProductSortField } from './dto/list-products-query.dto';
import { Category, PaginatedProducts, Product } from './product.types';
import { SupabaseProductsRepository } from './supabase-products.repository';

export const PRODUCTS_REPOSITORY = Symbol('PRODUCTS_REPOSITORY');

/** Filtres résolus par le service (catégorie déjà classée racine / sous-catégorie). */
export interface ProductListQuery {
  page: number;
  pageSize: number;
  includeInactive: boolean;
  search?: string;
  /** Slug d'une catégorie racine : toutes ses sous-catégories. */
  rootCategory?: string;
  subcategory?: string;
  brand?: string;
  region?: Region;
  vintage?: string;
  priceMin?: number;
  priceMax?: number;
  inStock?: boolean;
  sortBy: ProductSortField;
  sortOrder: 'asc' | 'desc';
}

/**
 * Persistance du catalogue. Les règles métier (catégories, prix minimum,
 * slug généré) restent dans `ProductsService` ; le dépôt garantit seulement
 * l'unicité du slug (409).
 */
export interface ProductsRepository {
  listCategories(): Promise<Category[]>;
  list(query: ProductListQuery): Promise<PaginatedProducts>;
  findById(id: string): Promise<Product | null>;
  findBySlug(slug: string): Promise<Product | null>;
  /** Slugs déjà pris parmi `base` et `base-2`, `base-3`… (base tronquée à 115 caractères pour les suffixes). */
  slugsLike(base: string): Promise<Set<string>>;
  insert(product: Product): Promise<Product>;
  update(product: Product): Promise<Product | null>;
  delete(id: string): Promise<boolean>;
}

/** Catalogue public : en base dès que Supabase est configuré (sans exiger l'auth Supabase). */
export function createProductsRepository(): ProductsRepository {
  return databaseConfigured() ? new SupabaseProductsRepository() : new InMemoryProductsRepository();
}

function vintageRank(vintage: string): number {
  return vintage === 'NV' ? 10_000 : Number(vintage);
}

function copy(product: Product): Product {
  return { ...product, images: [...product.images] };
}

/** Catalogue en mémoire, vide au démarrage (dev et tests sans base). */
export class InMemoryProductsRepository implements ProductsRepository {
  private readonly products = new Map<string, Product>();

  async listCategories(): Promise<Category[]> {
    return CATALOG_CATEGORIES.map((category) => ({ ...category }));
  }

  async list(query: ProductListQuery): Promise<PaginatedProducts> {
    const { page, pageSize, search, rootCategory, subcategory, brand, region, vintage, priceMin, priceMax, inStock, sortBy, sortOrder } = query;
    let items = [...this.products.values()];
    if (!query.includeInactive) items = items.filter((product) => product.isActive);
    if (search) {
      const needle = foldText(search.trim());
      items = items.filter((product) =>
        [product.name, product.brand, product.description].some((field) => foldText(field).includes(needle)),
      );
    }
    if (rootCategory) items = items.filter((product) => product.category === rootCategory);
    if (subcategory) items = items.filter((product) => product.subcategory === subcategory);
    if (brand) {
      const wanted = foldText(brand.trim());
      items = items.filter((product) => foldText(product.brand) === wanted);
    }
    if (region) items = items.filter((product) => product.region === region);
    if (vintage) items = items.filter((product) => product.vintage === vintage);
    if (priceMin !== undefined) items = items.filter((product) => product.price >= priceMin);
    if (priceMax !== undefined) items = items.filter((product) => product.price <= priceMax);
    if (inStock !== undefined) items = items.filter((product) => (product.stock > 0) === inStock);

    const direction = sortOrder === 'asc' ? 1 : -1;
    items.sort((a, b) => {
      let order: number;
      switch (sortBy) {
        case 'price':
          order = a.price - b.price;
          break;
        case 'name':
          order = a.name.localeCompare(b.name, 'fr');
          break;
        case 'vintage':
          // Les non millésimés (NV) sont classés comme les plus récents : en tête en
          // ordre décroissant, en fin en ordre croissant (même ordre que SQL : « NV » > « 2019 »).
          order = vintageRank(a.vintage) - vintageRank(b.vintage);
          break;
        case 'createdAt':
        default:
          order = a.createdAt.localeCompare(b.createdAt);
      }
      // Ordre total, pour une pagination stable.
      return (order || a.slug.localeCompare(b.slug)) * direction;
    });

    const start = (page - 1) * pageSize;
    return toPage(items.slice(start, start + pageSize).map(copy), items.length, page, pageSize);
  }

  async findById(id: string): Promise<Product | null> {
    const product = this.products.get(id.toLowerCase());
    return product ? copy(product) : null;
  }

  async findBySlug(slug: string): Promise<Product | null> {
    const product = [...this.products.values()].find((candidate) => candidate.slug === slug);
    return product ? copy(product) : null;
  }

  async slugsLike(base: string): Promise<Set<string>> {
    return new Set(
      [...this.products.values()]
        .map((product) => product.slug)
        .filter((slug) => slug === base || slug.startsWith(`${base.slice(0, 115)}-`)),
    );
  }

  async insert(product: Product): Promise<Product> {
    this.assertSlugFree(product.slug, product.id);
    this.products.set(product.id, copy(product));
    return copy(product);
  }

  async update(product: Product): Promise<Product | null> {
    if (!this.products.has(product.id)) return null;
    this.assertSlugFree(product.slug, product.id);
    this.products.set(product.id, copy(product));
    return copy(product);
  }

  async delete(id: string): Promise<boolean> {
    return this.products.delete(id);
  }

  private assertSlugFree(slug: string, exceptId: string): void {
    const taken = [...this.products.values()].some((product) => product.slug === slug && product.id !== exceptId);
    if (taken) throw new ConflictException(`Le slug ${slug} est déjà utilisé`);
  }
}
