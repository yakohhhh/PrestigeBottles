import { ConflictException } from '@nestjs/common';
import {
  accentInsensitivePattern,
  anyColumnMatches,
  DbProvider,
  DbResult,
  defaultDb,
  fetchAll,
  fetchPage,
  isUuid,
  pageBounds,
  toIso,
  toNumber,
  toOptionalNumber,
  toPage,
  unwrap,
} from '../database/postgrest';
import { Region } from '../shared/types';
import type { ProductListQuery, ProductsRepository } from './products.repository';
import type { ProductSortField } from './dto/list-products-query.dto';
import { Category, PaginatedProducts, Product } from './product.types';

/** Ligne de `public.categories`. */
export interface CategoryRow {
  id: string;
  name: string;
  slug: string;
  image: string | null;
  parent_id: string | null;
  position: number;
}

/** Ligne de `public.products`. */
export interface ProductRow {
  id: string;
  name: string;
  slug: string;
  description: string;
  price: number | string;
  compare_at_price: number | string | null;
  images: string[] | null;
  category: string;
  subcategory: string | null;
  brand: string;
  volume: number;
  alcohol_percentage: number | string;
  vintage: string;
  region: Region;
  stock: number;
  is_active: boolean;
  wine_vintage_id?: string | null;
  created_at: string;
  updated_at: string;
}

export function categoryFromRow(row: CategoryRow): Category {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    ...(row.image ? { image: row.image } : {}),
    parentId: row.parent_id,
  };
}

/** Racines par position, chacune suivie de ses sous-catégories (ordre de `CATALOG_CATEGORIES`). */
export function sortCategoryRows(rows: CategoryRow[]): CategoryRow[] {
  const byPosition = (a: CategoryRow, b: CategoryRow) => a.position - b.position || a.slug.localeCompare(b.slug);
  const roots = rows.filter((row) => row.parent_id === null).sort(byPosition);
  const ordered = roots.flatMap((root) => [root, ...rows.filter((row) => row.parent_id === root.id).sort(byPosition)]);
  const orphans = rows.filter((row) => !ordered.includes(row));
  return [...ordered, ...orphans];
}

export function productFromRow(row: ProductRow): Product {
  const compareAtPrice = toOptionalNumber(row.compare_at_price);
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    description: row.description,
    price: toNumber(row.price),
    ...(compareAtPrice !== undefined ? { compareAtPrice } : {}),
    images: [...(row.images ?? [])],
    category: row.category,
    ...(row.subcategory ? { subcategory: row.subcategory } : {}),
    brand: row.brand,
    volume: row.volume,
    alcoholPercentage: toNumber(row.alcohol_percentage),
    vintage: row.vintage,
    region: row.region,
    stock: row.stock,
    isActive: row.is_active,
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}

/** Colonnes écrites par l'application ; dates gérées par la base (défaut + trigger). */
export function productToRow(product: Product): Omit<ProductRow, 'created_at' | 'updated_at'> {
  return {
    id: product.id,
    name: product.name,
    slug: product.slug,
    description: product.description,
    price: product.price,
    compare_at_price: product.compareAtPrice ?? null,
    images: [...product.images],
    category: product.category,
    subcategory: product.subcategory ?? null,
    brand: product.brand,
    volume: product.volume,
    alcohol_percentage: product.alcoholPercentage,
    vintage: product.vintage,
    region: product.region,
    stock: product.stock,
    is_active: product.isActive,
  };
}

const SORT_COLUMNS: Record<ProductSortField, string> = {
  createdAt: 'created_at',
  price: 'price',
  name: 'name',
  // Texte : « NV » se classe après les années, comme les non millésimés en mémoire.
  vintage: 'vintage',
};

const SEARCH_COLUMNS = ['name', 'brand', 'description'] as const;

/**
 * Catalogue dans `public.products` / `public.categories`. Recherche sans
 * accents par expression régulière (`imatch`) : suffisant pour un catalogue de
 * quelques milliers de références ; l'index trigramme `products_name_trgm`
 * servira une future RPC de recherche floue (voir docs/database.md).
 */
export class SupabaseProductsRepository implements ProductsRepository {
  constructor(private readonly db: DbProvider = defaultDb) {}

  async listCategories(): Promise<Category[]> {
    const rows = unwrap(await this.db().from('categories').select('*'), 'catégories') as CategoryRow[] | null;
    return sortCategoryRows(rows ?? []).map(categoryFromRow);
  }

  async list(query: ProductListQuery): Promise<PaginatedProducts> {
    const { page, pageSize, search, rootCategory, subcategory, brand, region, vintage, priceMin, priceMax, inStock, sortBy, sortOrder } = query;
    const pattern = search ? accentInsensitivePattern(search) : undefined;
    const brandPattern = brand ? accentInsensitivePattern(brand) : undefined;
    if (pattern === null || brandPattern === null) return toPage([], 0, page, pageSize);

    const filtered = (head: boolean) => {
      let q = this.db().from('products').select('*', { count: 'exact', head });
      if (!query.includeInactive) q = q.eq('is_active', true);
      if (pattern) q = q.or(anyColumnMatches(SEARCH_COLUMNS, pattern));
      if (rootCategory) q = q.eq('category', rootCategory);
      if (subcategory) q = q.eq('subcategory', subcategory);
      if (brandPattern) q = q.filter('brand', 'imatch', `^${brandPattern}$`);
      if (region) q = q.eq('region', region);
      if (vintage) q = q.eq('vintage', vintage);
      if (priceMin !== undefined) q = q.gte('price', priceMin);
      if (priceMax !== undefined) q = q.lte('price', priceMax);
      if (inStock === true) q = q.gt('stock', 0);
      if (inStock === false) q = q.eq('stock', 0);
      return q;
    };
    const ascending = sortOrder === 'asc';
    const { from, to } = pageBounds(page, pageSize);
    const { rows, total } = await fetchPage<ProductRow>(
      () => filtered(false).order(SORT_COLUMNS[sortBy], { ascending }).order('slug', { ascending }).range(from, to),
      () => filtered(true),
      'liste produits',
    );
    return toPage(rows.map(productFromRow), total, page, pageSize);
  }

  async findById(id: string): Promise<Product | null> {
    if (!isUuid(id)) return null;
    return this.single(await this.db().from('products').select('*').eq('id', id.toLowerCase()).maybeSingle(), 'lecture produit');
  }

  async findBySlug(slug: string): Promise<Product | null> {
    return this.single(await this.db().from('products').select('*').eq('slug', slug).maybeSingle(), 'lecture produit');
  }

  async slugsLike(base: string): Promise<Set<string>> {
    // `base` ne contient que [a-z0-9-] (slugify) : aucun métacaractère à échapper.
    const rows = await fetchAll<{ slug: string }>(
      (from, to) => this.db().from('products').select('slug')
        .filter('slug', 'match', `^(${base}|${base.slice(0, 115)}-[0-9]+)$`).order('slug').range(from, to),
      'slugs produits',
    );
    return new Set(rows.map((row) => row.slug));
  }

  async insert(product: Product): Promise<Product> {
    const result = await this.db().from('products').insert(productToRow(product)).select('*').single();
    return productFromRow(this.unwrapWrite(result, product.slug, 'création produit') as ProductRow);
  }

  async update(product: Product): Promise<Product | null> {
    const changes: Partial<ProductRow> = productToRow(product);
    delete changes.id;
    const result = await this.db().from('products').update(changes).eq('id', product.id).select('*').maybeSingle();
    const row = this.unwrapWrite(result, product.slug, 'mise à jour produit') as ProductRow | null;
    return row ? productFromRow(row) : null;
  }

  async delete(id: string): Promise<boolean> {
    if (!isUuid(id)) return false;
    const result = await this.db().from('products').delete().eq('id', id).select('id');
    return (unwrap(result, 'suppression produit') ?? []).length > 0;
  }

  private single(result: DbResult<unknown>, context: string): Product | null {
    const row = unwrap(result, context) as ProductRow | null;
    return row ? productFromRow(row) : null;
  }

  /** Seule contrainte d'unicité métier de la table : le slug. */
  private unwrapWrite(result: DbResult<unknown>, slug: string, context: string): unknown {
    if (result.error?.code === '23505') throw new ConflictException(`Le slug ${slug} est déjà utilisé`);
    return unwrap(result, context);
  }
}
