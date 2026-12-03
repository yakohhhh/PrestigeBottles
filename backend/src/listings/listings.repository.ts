import { foldText, toPage } from '../database/postgrest';
import { userDataPersisted } from '../database/supabase-admin';
import { BottleFormatName, WineType } from '../shared/eligibility';
import { Region } from '../shared/types';
import { ListingSortField } from './dto/list-listings-query.dto';
import { ListingStatus, MarketplaceListing, PaginatedListings } from './listing.types';
import { SupabaseListingsRepository } from './supabase-listings.repository';

export const LISTINGS_REPOSITORY = Symbol('LISTINGS_REPOSITORY');

export interface ListingListQuery {
  page: number;
  pageSize: number;
  search?: string;
  region?: Region;
  wineType?: WineType;
  vintage?: string;
  format?: BottleFormatName;
  priceMin?: number;
  priceMax?: number;
  sortBy: ListingSortField;
  sortOrder: 'asc' | 'desc';
}

/** Périmètre d'une liste : statuts visibles et, pour « mes annonces », le vendeur. */
export interface ListingScope {
  statuses?: readonly ListingStatus[];
  sellerId?: string;
}

/** Garde d'une écriture : elle n'a lieu que si l'annonce est encore dans cet état. */
export interface ListingGuard {
  sellerId?: string;
  statuses: readonly ListingStatus[];
}

export type ListingPatch = Partial<Omit<MarketplaceListing, 'id' | 'sellerId' | 'createdAt' | 'updatedAt'>>;

export interface ListingsRepository {
  insert(listing: MarketplaceListing): Promise<MarketplaceListing>;
  findById(id: string): Promise<MarketplaceListing | null>;
  list(query: ListingListQuery, scope: ListingScope): Promise<PaginatedListings>;
  /** `null` si l'annonce n'existe pas ou ne respecte plus la garde (écriture concurrente). */
  update(id: string, patch: ListingPatch, guard: ListingGuard): Promise<MarketplaceListing | null>;
  delete(id: string, guard: ListingGuard): Promise<boolean>;
  /** Mémoire seulement : en base, supprimer le compte efface les annonces en cascade (#262). */
  forgetOwner?(ownerId: string): void;
}

export function createListingsRepository(): ListingsRepository {
  return userDataPersisted() ? new SupabaseListingsRepository() : new InMemoryListingsRepository();
}

function copy(listing: MarketplaceListing): MarketplaceListing {
  return { ...listing, images: [...listing.images], ...(listing.condition ? { condition: { ...listing.condition } } : {}) };
}

function vintageRank(vintage: string): number {
  return vintage === 'NV' ? 10_000 : Number(vintage);
}

function passes(listing: MarketplaceListing, guard: ListingGuard): boolean {
  return (guard.sellerId === undefined || listing.sellerId === guard.sellerId) && guard.statuses.includes(listing.status);
}

/** Annonces en mémoire (dev et tests sans base). */
export class InMemoryListingsRepository implements ListingsRepository {
  private readonly listings = new Map<string, MarketplaceListing>();

  async insert(listing: MarketplaceListing): Promise<MarketplaceListing> {
    this.listings.set(listing.id, copy(listing));
    return copy(listing);
  }

  async findById(id: string): Promise<MarketplaceListing | null> {
    const listing = this.listings.get(id.toLowerCase());
    return listing ? copy(listing) : null;
  }

  async list(query: ListingListQuery, scope: ListingScope): Promise<PaginatedListings> {
    const { page, pageSize, search, region, wineType, vintage, format, priceMin, priceMax, sortBy, sortOrder } = query;
    let items = [...this.listings.values()];
    if (scope.sellerId !== undefined) items = items.filter((listing) => listing.sellerId === scope.sellerId);
    if (scope.statuses) items = items.filter((listing) => scope.statuses!.includes(listing.status));
    if (search) {
      const needle = foldText(search.trim());
      items = items.filter((listing) => foldText(listing.title).includes(needle) || foldText(listing.description).includes(needle));
    }
    if (region) items = items.filter((listing) => listing.region === region);
    if (wineType) items = items.filter((listing) => listing.wineType === wineType);
    if (vintage) items = items.filter((listing) => listing.vintage === vintage);
    if (format) items = items.filter((listing) => listing.format === format);
    if (priceMin !== undefined) items = items.filter((listing) => listing.priceEur >= priceMin);
    if (priceMax !== undefined) items = items.filter((listing) => listing.priceEur <= priceMax);

    const direction = sortOrder === 'asc' ? 1 : -1;
    items.sort((a, b) => {
      const order =
        sortBy === 'priceEur' ? a.priceEur - b.priceEur
          : sortBy === 'vintage' ? vintageRank(a.vintage) - vintageRank(b.vintage)
            : a.createdAt.localeCompare(b.createdAt);
      return (order || a.id.localeCompare(b.id)) * direction;
    });
    const start = (page - 1) * pageSize;
    return toPage(items.slice(start, start + pageSize).map(copy), items.length, page, pageSize);
  }

  async update(id: string, patch: ListingPatch, guard: ListingGuard): Promise<MarketplaceListing | null> {
    const current = this.listings.get(id);
    if (!current || !passes(current, guard)) return null;
    const next: MarketplaceListing = { ...current };
    for (const [key, value] of Object.entries(patch) as [keyof ListingPatch, unknown][]) {
      if (value === undefined) continue;
      if (value === null) delete (next as Partial<MarketplaceListing>)[key];
      else (next as unknown as Record<string, unknown>)[key] = value;
    }
    next.updatedAt = new Date(Math.max(Date.now(), Date.parse(current.updatedAt) + 1)).toISOString();
    this.listings.set(id, copy(next));
    return copy(next);
  }

  async delete(id: string, guard: ListingGuard): Promise<boolean> {
    const current = this.listings.get(id);
    if (!current || !passes(current, guard)) return false;
    return this.listings.delete(id);
  }

  forgetOwner(ownerId: string): void {
    for (const listing of this.listings.values()) if (listing.sellerId === ownerId) this.listings.delete(listing.id);
  }
}
