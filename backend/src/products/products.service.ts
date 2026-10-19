import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { v4 as uuidv4 } from 'uuid';
import { isUuid } from '../database/postgrest';
import { ELIGIBLE_ROOT_CATEGORIES, looksLikeSpirit, MIN_BOTTLE_PRICE_EUR } from '../shared/eligibility';
import { CreateProductDto } from './dto/create-product.dto';
import { ListProductsQueryDto } from './dto/list-products-query.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { Category, PaginatedProducts, Product } from './product.types';
import { createProductsRepository, ProductListQuery, PRODUCTS_REPOSITORY, ProductsRepository } from './products.repository';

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

/** Degré maximal d'un vin ou d'un champagne (vins mutés compris) ; au-delà, un spiritueux. */
export const MAX_WINE_ALCOHOL_PERCENTAGE = 22;
/** Contenances admises par la table `products` (18,7 cl à 30 L). */
export const MIN_PRODUCT_VOLUME_ML = 187;
export const MAX_PRODUCT_VOLUME_ML = 30_000;

/** Champs facultatifs qu'une mise à jour peut retirer en envoyant `null`. */
const CLEARABLE_FIELDS = new Set<keyof Product>(['compareAtPrice', 'subcategory']);

export interface ListProductsOptions {
  /** Vue d'administration : inclut les références inactives. */
  includeInactive?: boolean;
}

/**
 * Catalogue produits (#26) : vins et champagnes de 50 € minimum. Persisté dans
 * Supabase (`products`, `categories`) dès que la base est configurée, sinon en
 * mémoire et vide au démarrage. La lecture est publique ; l'écriture est
 * réservée aux administrateurs (contrôle fait par le contrôleur / la route embarquée).
 */
@Injectable()
export class ProductsService {
  private readonly repository: ProductsRepository;

  constructor(@Optional() @Inject(PRODUCTS_REPOSITORY) repository?: ProductsRepository) {
    this.repository = repository ?? createProductsRepository();
  }

  async listCategories(): Promise<Category[]> {
    return this.repository.listCategories();
  }

  async listProducts(query: ListProductsQueryDto, options: ListProductsOptions = {}): Promise<PaginatedProducts> {
    const { page = 1, pageSize = 20, priceMin, priceMax } = query;
    if (priceMin !== undefined && priceMax !== undefined && priceMin > priceMax) {
      throw new BadRequestException('priceMin doit être inférieur ou égal à priceMax');
    }
    const resolved: ProductListQuery = {
      page,
      pageSize,
      includeInactive: options.includeInactive ?? false,
      search: query.search?.trim() || undefined,
      brand: query.brand?.trim() || undefined,
      region: query.region,
      vintage: query.vintage,
      priceMin,
      priceMax,
      inStock: query.inStock,
      sortBy: query.sortBy ?? 'createdAt',
      sortOrder: query.sortOrder ?? 'desc',
    };
    if (query.category) {
      const selected = (await this.repository.listCategories()).find((category) => category.slug === query.category);
      if (!selected) return { items: [], total: 0, page, pageSize, totalPages: 1 };
      if (selected.parentId === null) resolved.rootCategory = selected.slug;
      else resolved.subcategory = selected.slug;
    }
    return this.repository.list(resolved);
  }

  /**
   * Fiche publique par id ou par slug ; une référence inactive est
   * indiscernable d'une référence inexistante hors administration.
   */
  async getProduct(idOrSlug: string, options: ListProductsOptions = {}): Promise<Product | null> {
    // Un slug peut avoir la forme d'un UUID : recherche par slug si l'id ne correspond à rien.
    const product = (isUuid(idOrSlug) ? await this.repository.findById(idOrSlug) : null)
      ?? await this.repository.findBySlug(idOrSlug);
    if (!product || (!product.isActive && !options.includeInactive)) return null;
    return product;
  }

  async createProduct(input: CreateProductDto): Promise<Product> {
    const now = new Date().toISOString();
    const product: Product = {
      name: input.name,
      slug: input.slug ?? '',
      description: input.description,
      price: input.price,
      images: [...(input.images ?? [])],
      category: input.category,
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
    if (input.compareAtPrice !== undefined && input.compareAtPrice !== null) product.compareAtPrice = input.compareAtPrice;
    if (input.subcategory !== undefined && input.subcategory !== null) product.subcategory = input.subcategory;
    await this.assertConsistent(product);

    if (input.slug) {
      // Contrôle préalable pour un message clair ; la contrainte d'unicité tranche les courses.
      if (await this.repository.findBySlug(input.slug)) throw new ConflictException(`Le slug ${input.slug} est déjà utilisé`);
      return this.repository.insert(product);
    }
    const base = slugify(`${input.name} ${input.vintage}`) || 'produit';
    // Slug généré : une écriture concurrente du même slug relance le calcul.
    for (let attempt = 0; ; attempt++) {
      product.slug = uniqueSlug(base, await this.repository.slugsLike(base));
      try {
        return await this.repository.insert(product);
      } catch (error) {
        if (!(error instanceof ConflictException) || attempt >= 2) throw error;
      }
    }
  }

  async updateProduct(id: string, input: UpdateProductDto): Promise<Product> {
    const current = isUuid(id) ? await this.repository.findById(id) : null;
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
    await this.assertConsistent(next);
    if (next.slug !== current.slug) {
      const owner = await this.repository.findBySlug(next.slug);
      if (owner && owner.id !== id) throw new ConflictException(`Le slug ${next.slug} est déjà utilisé`);
    }
    next.updatedAt = laterTimestamp(current.updatedAt);
    const saved = await this.repository.update(next);
    if (!saved) throw new NotFoundException(`Product with id ${id} not found`);
    return saved;
  }

  async deleteProduct(id: string): Promise<void> {
    if (!(await this.repository.delete(id))) throw new NotFoundException(`Product with id ${id} not found`);
  }

  /**
   * Périmètre du site (même règle que la base : domaine `prix_eligible`,
   * contrainte `products_vins_champagnes`) : vins et champagnes, 50 € minimum.
   */
  private async assertConsistent(product: Product): Promise<void> {
    if (!(ELIGIBLE_ROOT_CATEGORIES as readonly string[]).includes(product.category)) {
      throw new BadRequestException(
        `Catégorie non autorisée : ${product.category}. Le catalogue ne propose que des vins et des champagnes (${ELIGIBLE_ROOT_CATEGORIES.join(', ')}).`,
      );
    }
    const categories = await this.repository.listCategories();
    const category = categories.find((candidate) => candidate.slug === product.category);
    if (!category || category.parentId !== null) {
      throw new BadRequestException(`Catégorie inconnue : ${product.category}`);
    }
    if (product.subcategory !== undefined) {
      const subcategory = categories.find((candidate) => candidate.slug === product.subcategory);
      if (!subcategory || subcategory.parentId !== category.id) {
        throw new BadRequestException(`Sous-catégorie inconnue pour ${product.category} : ${product.subcategory}`);
      }
    }
    if (!(product.price >= MIN_BOTTLE_PRICE_EUR)) {
      throw new BadRequestException(`Le prix doit être d'au moins ${MIN_BOTTLE_PRICE_EUR} € : le site ne vend pas de bouteille en dessous de ce seuil.`);
    }
    if (product.compareAtPrice !== undefined && product.compareAtPrice <= product.price) {
      throw new BadRequestException('compareAtPrice doit être supérieur au prix');
    }
    if (product.alcoholPercentage > MAX_WINE_ALCOHOL_PERCENTAGE) {
      throw new BadRequestException(`Degré d'alcool trop élevé pour un vin (${MAX_WINE_ALCOHOL_PERCENTAGE} % vol. maximum) : les spiritueux ne sont pas vendus.`);
    }
    if (product.volume < MIN_PRODUCT_VOLUME_ML || product.volume > MAX_PRODUCT_VOLUME_ML) {
      throw new BadRequestException(`La contenance doit être comprise entre ${MIN_PRODUCT_VOLUME_ML} et ${MAX_PRODUCT_VOLUME_ML} mL.`);
    }
    if (looksLikeSpirit(`${product.name} ${product.brand}`)) {
      throw new BadRequestException('Les spiritueux ne sont pas vendus : le catalogue est réservé aux vins et aux champagnes.');
    }
  }
}

function uniqueSlug(base: string, taken: Set<string>): string {
  if (!taken.has(base)) return base;
  for (let suffix = 2; ; suffix++) {
    const candidate = `${base.slice(0, 115)}-${suffix}`;
    if (!taken.has(candidate)) return candidate;
  }
}

/** Horodatage strictement postérieur au précédent (deux écritures dans la même milliseconde). */
function laterTimestamp(previous: string): string {
  const now = Date.now();
  const before = Date.parse(previous);
  return new Date(now > before ? now : before + 1).toISOString();
}
