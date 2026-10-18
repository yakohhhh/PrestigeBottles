import { BottleFormatName, WineType } from '../shared/eligibility';
import { BottleCondition, Region } from '../shared/types';

/** Cycle de vie d'une annonce (enum SQL `listing_status`). */
export const LISTING_STATUSES = ['brouillon', 'active', 'reservee', 'vendue', 'retiree'] as const;
export type ListingStatus = (typeof LISTING_STATUSES)[number];

/** Statuts visibles de tous (même règle que la politique RLS « annonces publiques »). */
export const PUBLIC_LISTING_STATUSES = ['active', 'reservee', 'vendue'] as const satisfies readonly ListingStatus[];

/**
 * Transitions qu'un vendeur peut appliquer lui-même. `vendue` n'est posée que
 * par un administrateur, une fois la vente conclue (`mark-sold`) : le
 * déclencheur SQL en fait alors une observation de marché.
 */
export const SELLER_TRANSITIONS: Readonly<Record<ListingStatus, readonly ListingStatus[]>> = {
  brouillon: ['active', 'retiree'],
  active: ['reservee', 'retiree'],
  reservee: ['active', 'retiree'],
  retiree: ['brouillon'],
  vendue: [],
};

/** Une annonce ne peut être supprimée que hors ligne (même règle que la RLS). */
export const DELETABLE_STATUSES = ['brouillon', 'retiree'] as const satisfies readonly ListingStatus[];

/** Une vente ne se conclut que sur une annonce publiée ou réservée. */
export const SELLABLE_STATUSES = ['active', 'reservee'] as const satisfies readonly ListingStatus[];

/** Annonce de revente entre membres (`public.marketplace_listings`). */
export interface MarketplaceListing {
  id: string;
  sellerId: string;
  /** Bouteille de la cave du vendeur dont provient l'annonce (facultatif). */
  cellarBottleId?: string;
  /** Millésime du référentiel : nécessaire pour que la vente alimente le marché. */
  wineVintageId?: string;
  title: string;
  vintage: string;
  region: Region;
  wineType: WineType;
  format: BottleFormatName;
  /** Prix unitaire (par bouteille du format indiqué), TTC, 50 € minimum par équivalent 75 cl. */
  priceEur: number;
  quantity: number;
  description: string;
  images: string[];
  condition?: BottleCondition;
  status: ListingStatus;
  soldPriceEur?: number;
  soldAt?: string;
  createdAt: string;
  updatedAt: string;
}

/** Vue publique : ni vendeur ni lien vers sa cave privée. */
export type PublicListing = Omit<MarketplaceListing, 'sellerId' | 'cellarBottleId'>;

export function toPublicListing(listing: MarketplaceListing): PublicListing {
  const copy: Partial<MarketplaceListing> = { ...listing, images: [...listing.images] };
  delete copy.sellerId;
  delete copy.cellarBottleId;
  return copy as PublicListing;
}

export interface PaginatedListings<T = MarketplaceListing> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}
