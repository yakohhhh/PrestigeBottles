import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { v4 as uuidv4 } from 'uuid';
import { SEED_CATEGORIES, SEED_PRODUCTS } from './catalog.data';
import { CreateProductDto } from './dto/create-product.dto';
import { ListProductsQueryDto } from './dto/list-products-query.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { Category, PaginatedProducts, Product } from './product.types';

/** `Château d'Yquem 2015` → `chateau-d-yquem-2015`. */
export function slugify(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120)
    .replace(/-+$/g, '');
}

/** Champs facultatifs qu'une mise à jour peut retirer en envoyant `null`. */
const CLEARABLE_FIELDS = new Set<keyof Product>(['compareAtPrice', 'subcategory']);

/**
 * Identifiant stable d'une référence du catalogue initial, dérivé de son slug
 * (format UUID v5) : identique d'un redémarrage ou d'une instance serverless à l'autre.
 */
export function seedProductId(slug: string): string {
  const hash = createHash('sha1').update(`prestige-bottles/product/${slug}`).digest();
  hash[6] = (hash[6] & 0x0f) | 0x50;
  hash[8] = (hash[8] & 0x3f) | 0x80;
  const hex = hash.subarray(0, 16).toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface ListProductsOptions {
  /** Vue d'administration : inclut les références inactives. */
  includeInactive?: boolean;
}

/**
 * Catalogue produits (#26), en mémoire comme le reste du backend : les écritures
 * sont perdues au redémarrage et, en mode embarqué (Vercel), propres à chaque
 * instance. La lecture est publique ; l'écriture est réservée aux administrateurs
 * (contrôle fait par le contrôleur / la route embarquée).
 */
@Injectable()
export class ProductsService {
  private readonly categories = new Map<string, Category>();
  private readonly products = new Map<string, Product>();

  constructor() {
    for (const category of SEED_CATEGORIES) this.categories.set(category.slug, { ...category });
    const seededAt = new Date('2026-09-01T08:00:00.000Z').getTime();
    SEED_PRODUCTS.forEach((seed, index) => {
      // Dates échelonnées : le tri par défaut (nouveautés) reste stable.
      const timestamp = new Date(seededAt + index * 3_600_000).toISOString();
      const slug = this.uniqueSlug(slugify(`${seed.name} ${seed.vintage}`));
      const product: Product = {
        ...seed,
        id: seedProductId(slug),
        slug,
        images: [...(seed.images ?? [])],
        isActive: seed.isActive ?? true,
        createdAt: timestamp,
        updatedAt: timestamp,
      };
      this.products.set(product.id, product);
    });
  }

  listCategories(): Category[] {
    return Array.from(this.categories.values()).map((category) => ({ ...category }));
  }

  listProducts(query: ListProductsQueryDto, options: ListProductsOptions = {}): PaginatedProducts {
    const {
      page = 1,
      pageSize = 20,
      search,
      category,
      brand,
      region,
      vintage,
      priceMin,
      priceMax,
      inStock,
      sortBy = 'createdAt',
      sortOrder = 'desc',
    } = query;
    if (priceMin !== undefined && priceMax !== undefined && priceMin > priceMax) {
      throw new BadRequestException('priceMin doit être inférieur ou égal à priceMax');
    }

    let items = Array.from(this.products.values());
    if (!options.includeInactive) items = items.filter((product) => product.isActive);
    if (search) {
      const needle = normalize(search.trim());
      items = items.filter((product) =>
        [product.name, product.brand, product.description].some((field) => normalize(field).includes(needle)),
      );
    }
    if (category) {
      const selected = this.categories.get(category);
      if (!selected) {
        items = [];
      } else if (selected.parentId === null) {
        items = items.filter((product) => product.category === selected.slug);
      } else {
        items = items.filter((product) => product.subcategory === selected.slug);
      }
    }
    if (brand) {
      const wanted = normalize(brand.trim());
      items = items.filter((product) => normalize(product.brand) === wanted);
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
          // ordre décroissant, en fin en ordre croissant.
          order = vintageRank(a.vintage) - vintageRank(b.vintage);
          break;
        case 'createdAt':
        default:
          order = a.createdAt.localeCompare(b.createdAt);
      }
      // Ordre total, pour une pagination stable.
      return (order || a.slug.localeCompare(b.slug)) * direction;
    });

    const total = items.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const start = (page - 1) * pageSize;
    return {
      items: items.slice(start, start + pageSize).map(copy),
      total,
      page,
      pageSize,
      totalPages,
    };
  }

  /**
   * Fiche publique par id ou par slug ; une référence inactive est
   * indiscernable d'une référence inexistante hors administration.
   */
  getProduct(idOrSlug: string, options: ListProductsOptions = {}): Product | null {
    // Un slug peut avoir la forme d'un UUID : recherche par slug si l'id ne correspond à rien.
    const product = (UUID_PATTERN.test(idOrSlug) ? this.products.get(idOrSlug.toLowerCase()) : undefined)
      ?? Array.from(this.products.values()).find((candidate) => candidate.slug === idOrSlug);
    if (!product || (!product.isActive && !options.includeInactive)) return null;
    return copy(product);
  }

  createProduct(input: CreateProductDto): Product {
    const now = new Date().toISOString();
    const product: Product = {
      name: input.name,
      slug: input.slug ?? '',
      description: input.description,
      price: input.price,
      compareAtPrice: input.compareAtPrice ?? undefined,
      images: [...(input.images ?? [])],
      category: input.category,
      subcategory: input.subcategory ?? undefined,
      brand: input.brand,
      volume: input.volume,
      alcoholPercentage: input.alcoholPercentage,
      vintage: input.vintage,
      region: input.region,
      stock: input.stock,
      isActive: input.isActive ?? true,
      id: uuidv4(),
      createdAt: now,
      updatedAt: now,
    };
    this.assertConsistent(product);
    if (input.slug) {
      this.assertSlugAvailable(input.slug);
    } else {
      product.slug = this.uniqueSlug(slugify(`${input.name} ${input.vintage}`) || 'produit');
    }
    this.products.set(product.id, product);
    return copy(product);
  }

  updateProduct(id: string, input: UpdateProductDto): Product {
    const current = this.products.get(id);
    if (!current) throw new NotFoundException(`Product with id ${id} not found`);
    const next: Product = { ...current, images: [...current.images] };
    for (const [key, value] of Object.entries(input) as [keyof Product, unknown][]) {
      if (value === undefined) continue;
      if (value === null) {
        // Seuls les champs facultatifs peuvent être retirés.
        if (!CLEARABLE_FIELDS.has(key)) throw new BadRequestException(`${key} ne peut pas être vide`);
        delete (next as Partial<Product>)[key];
        continue;
      }
      (next as unknown as Record<string, unknown>)[key] = key === 'images' ? [...(value as string[])] : value;
    }
    this.assertConsistent(next);
    if (next.slug !== current.slug) this.assertSlugAvailable(next.slug, id);
    next.updatedAt = laterTimestamp(current.updatedAt);
    this.products.set(id, next);
    return copy(next);
  }

  deleteProduct(id: string): void {
    if (!this.products.delete(id)) throw new NotFoundException(`Product with id ${id} not found`);
  }

  private assertConsistent(product: Product): void {
    const category = this.categories.get(product.category);
    if (!category || category.parentId !== null) {
      throw new BadRequestException(`Catégorie inconnue : ${product.category}`);
    }
    if (product.subcategory !== undefined) {
      const subcategory = this.categories.get(product.subcategory);
      if (!subcategory || subcategory.parentId !== category.id) {
        throw new BadRequestException(`Sous-catégorie inconnue pour ${product.category} : ${product.subcategory}`);
      }
    }
    if (product.compareAtPrice !== undefined && product.compareAtPrice <= product.price) {
      throw new BadRequestException('compareAtPrice doit être supérieur au prix');
    }
  }

  private assertSlugAvailable(slug: string, exceptId?: string): void {
    const taken = Array.from(this.products.values()).some((product) => product.slug === slug && product.id !== exceptId);
    if (taken) throw new ConflictException(`Le slug ${slug} est déjà utilisé`);
  }

  private uniqueSlug(base: string): string {
    const taken = new Set(Array.from(this.products.values(), (product) => product.slug));
    if (!taken.has(base)) return base;
    for (let suffix = 2; ; suffix++) {
      const candidate = `${base.slice(0, 115)}-${suffix}`;
      if (!taken.has(candidate)) return candidate;
    }
  }
}

function normalize(value: string): string {
  return value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

function vintageRank(vintage: string): number {
  return vintage === 'NV' ? 10_000 : Number(vintage);
}

function copy(product: Product): Product {
  return { ...product, images: [...product.images] };
}

/** Horodatage strictement postérieur au précédent (deux écritures dans la même milliseconde). */
function laterTimestamp(previous: string): string {
  const now = Date.now();
  const before = Date.parse(previous);
  return new Date(now > before ? now : before + 1).toISOString();
}
