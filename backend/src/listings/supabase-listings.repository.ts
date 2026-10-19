import {
  accentInsensitivePattern,
  anyColumnMatches,
  DbProvider,
  defaultDb,
  fetchPage,
  isUuid,
  pageBounds,
  toIso,
  toNumber,
  toOptionalNumber,
  toPage,
  unwrap,
} from '../database/postgrest';
import { BottleFormatName, WineType } from '../shared/eligibility';
import { BottleCondition, Region } from '../shared/types';
import type { ListingSortField } from './dto/list-listings-query.dto';
import { ListingStatus, MarketplaceListing, PaginatedListings } from './listing.types';
import type { ListingGuard, ListingListQuery, ListingPatch, ListingScope, ListingsRepository } from './listings.repository';

/** Ligne de `public.marketplace_listings`. */
export interface ListingRow {
  id: string;
  seller_id: string;
  cellar_bottle_id: string | null;
  wine_vintage_id: string | null;
  title: string;
  vintage: string;
  region: Region;
  wine_type: WineType;
  format: BottleFormatName;
  price_eur: number | string;
  quantity: number;
  description: string;
  images: string[] | null;
  condition: BottleCondition | null;
  status: ListingStatus;
  sold_price_eur: number | string | null;
  sold_at: string | null;
  created_at: string;
  updated_at: string;
}

export function listingFromRow(row: ListingRow): MarketplaceListing {
  const soldPriceEur = toOptionalNumber(row.sold_price_eur);
  return {
    id: row.id,
    sellerId: row.seller_id,
    ...(row.cellar_bottle_id ? { cellarBottleId: row.cellar_bottle_id } : {}),
    ...(row.wine_vintage_id ? { wineVintageId: row.wine_vintage_id } : {}),
    title: row.title,
    vintage: row.vintage,
    region: row.region,
    wineType: row.wine_type,
    format: row.format,
    priceEur: toNumber(row.price_eur),
    quantity: row.quantity,
    description: row.description ?? '',
    images: [...(row.images ?? [])],
    ...(row.condition ? { condition: row.condition } : {}),
    status: row.status,
    ...(soldPriceEur !== undefined ? { soldPriceEur } : {}),
    ...(row.sold_at ? { soldAt: toIso(row.sold_at) } : {}),
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}

const COLUMNS: Record<keyof ListingPatch, keyof ListingRow> = {
  cellarBottleId: 'cellar_bottle_id',
  wineVintageId: 'wine_vintage_id',
  title: 'title',
  vintage: 'vintage',
  region: 'region',
  wineType: 'wine_type',
  format: 'format',
  priceEur: 'price_eur',
  quantity: 'quantity',
  description: 'description',
  images: 'images',
  condition: 'condition',
  status: 'status',
  soldPriceEur: 'sold_price_eur',
  soldAt: 'sold_at',
};

/** Champs fournis seulement ; `null` efface la colonne. */
export function listingPatchToRow(patch: ListingPatch): Partial<ListingRow> {
  const row: Record<string, unknown> = {};
  for (const [key, column] of Object.entries(COLUMNS) as [keyof ListingPatch, keyof ListingRow][]) {
    const value = patch[key];
    if (value !== undefined) row[column] = value;
  }
  return row as Partial<ListingRow>;
}

export function listingToRow(listing: MarketplaceListing): Omit<ListingRow, 'created_at' | 'updated_at'> {
  return {
    id: listing.id,
    seller_id: listing.sellerId,
    cellar_bottle_id: listing.cellarBottleId ?? null,
    wine_vintage_id: listing.wineVintageId ?? null,
    title: listing.title,
    vintage: listing.vintage,
    region: listing.region,
    wine_type: listing.wineType,
    format: listing.format,
    price_eur: listing.priceEur,
    quantity: listing.quantity,
    description: listing.description,
    images: [...listing.images],
    condition: listing.condition ?? null,
    status: listing.status,
    sold_price_eur: listing.soldPriceEur ?? null,
    sold_at: listing.soldAt ?? null,
  };
}

const SORT_COLUMNS: Record<ListingSortField, string> = {
  createdAt: 'created_at',
  priceEur: 'price_eur',
  vintage: 'vintage',
};

const TABLE = 'marketplace_listings';

/**
 * Annonces dans `public.marketplace_listings`. Les écritures portent la garde
 * (vendeur, statut attendu) dans le `WHERE` : pas de transition perdue entre
 * deux requêtes concurrentes.
 */
export class SupabaseListingsRepository implements ListingsRepository {
  constructor(private readonly db: DbProvider = defaultDb) {}

  async insert(listing: MarketplaceListing): Promise<MarketplaceListing> {
    const result = await this.db().from(TABLE).insert(listingToRow(listing)).select('*').single();
    return listingFromRow(unwrap(result, 'création annonce') as ListingRow);
  }

  async findById(id: string): Promise<MarketplaceListing | null> {
    if (!isUuid(id)) return null;
    const result = await this.db().from(TABLE).select('*').eq('id', id.toLowerCase()).maybeSingle();
    const row = unwrap(result, 'lecture annonce') as ListingRow | null;
    return row ? listingFromRow(row) : null;
  }

  async list(query: ListingListQuery, scope: ListingScope): Promise<PaginatedListings> {
    const { page, pageSize, search, region, wineType, vintage, format, priceMin, priceMax, sortBy, sortOrder } = query;
    const pattern = search ? accentInsensitivePattern(search) : undefined;
    if (pattern === null || scope.statuses?.length === 0) return toPage([], 0, page, pageSize);

    const filtered = (head: boolean) => {
      let q = this.db().from(TABLE).select('*', { count: 'exact', head });
      if (scope.sellerId !== undefined) q = q.eq('seller_id', scope.sellerId);
      if (scope.statuses) q = q.in('status', [...scope.statuses]);
      if (pattern) q = q.or(anyColumnMatches(['title', 'description'], pattern));
      if (region) q = q.eq('region', region);
      if (wineType) q = q.eq('wine_type', wineType);
      if (vintage) q = q.eq('vintage', vintage);
      if (format) q = q.eq('format', format);
      if (priceMin !== undefined) q = q.gte('price_eur', priceMin);
      if (priceMax !== undefined) q = q.lte('price_eur', priceMax);
      return q;
    };
    const ascending = sortOrder === 'asc';
    const { from, to } = pageBounds(page, pageSize);
    const { rows, total } = await fetchPage<ListingRow>(
      () => filtered(false).order(SORT_COLUMNS[sortBy], { ascending }).order('id', { ascending }).range(from, to),
      () => filtered(true),
      'liste annonces',
    );
    return toPage(rows.map(listingFromRow), total, page, pageSize);
  }

  async update(id: string, patch: ListingPatch, guard: ListingGuard): Promise<MarketplaceListing | null> {
    if (!isUuid(id)) return null;
    let q = this.db().from(TABLE).update(listingPatchToRow(patch)).eq('id', id).in('status', [...guard.statuses]);
    if (guard.sellerId !== undefined) q = q.eq('seller_id', guard.sellerId);
    const row = unwrap(await q.select('*').maybeSingle(), 'mise à jour annonce') as ListingRow | null;
    return row ? listingFromRow(row) : null;
  }

  async delete(id: string, guard: ListingGuard): Promise<boolean> {
    if (!isUuid(id)) return false;
    let q = this.db().from(TABLE).delete().eq('id', id).in('status', [...guard.statuses]);
    if (guard.sellerId !== undefined) q = q.eq('seller_id', guard.sellerId);
    return (unwrap(await q.select('id'), 'suppression annonce') ?? []).length > 0;
  }
}
