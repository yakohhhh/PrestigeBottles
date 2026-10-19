/**
 * Recherche, filtres, tri et pagination du catalogue (#27).
 *
 * Les paramètres d'URL de la page `/products` sont validés ici puis traduits
 * en requête `GET /products` : filtrage, tri et pagination sont faits par
 * l'API, sur les données réelles du catalogue.
 */

import type { ListProductsParams, Region } from "@/lib/api";
import {
  CATALOG_REGIONS,
  CATALOG_TYPES,
  isEligibleProduct,
  regionLabel,
  slugify,
  toCatalogProduct,
  type Product,
} from "@/lib/catalog/products";

export const CATALOG_PAGE_SIZE = 12;

export const SORT_OPTIONS = [
  { value: "recent", label: "Nouveautés" },
  { value: "prix-asc", label: "Prix croissant" },
  { value: "prix-desc", label: "Prix décroissant" },
  { value: "millesime", label: "Millésime" },
] as const;

export type CatalogSort = (typeof SORT_OPTIONS)[number]["value"];

export interface CatalogParams {
  q: string;
  /** Slug de type (catégorie ou sous-catégorie) ; un seul à la fois. */
  type?: string;
  region?: Region;
  prixMin?: number;
  prixMax?: number;
  sort: CatalogSort;
  page: number;
}

export interface CatalogResult {
  items: Product[];
  total: number;
  page: number;
  totalPages: number;
}

type RawSearchParams = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function toPositiveNumber(value: string | string[] | undefined): number | undefined {
  const raw = first(value);
  if (!raw) return undefined;
  const number = Number(raw);
  return Number.isFinite(number) && number >= 0 ? number : undefined;
}

/** Les paramètres viennent de l'URL : toute valeur inconnue est ignorée. */
export function parseCatalogParams(searchParams: RawSearchParams): CatalogParams {
  const sort = first(searchParams.sort);
  const page = Math.floor(Number(first(searchParams.page)));
  const type = first(searchParams.type);
  const region = first(searchParams.region);

  return {
    q: (first(searchParams.q) ?? "").trim().slice(0, 100),
    type: CATALOG_TYPES.some((option) => option.value === type) ? type : undefined,
    region: CATALOG_REGIONS.find((option) => slugify(option) === slugify(region ?? "")),
    prixMin: toPositiveNumber(searchParams.prixMin),
    prixMax: toPositiveNumber(searchParams.prixMax),
    sort: SORT_OPTIONS.some((option) => option.value === sort) ? (sort as CatalogSort) : "recent",
    page: Number.isFinite(page) && page > 0 ? page : 1,
  };
}

const SORTS: Record<CatalogSort, Pick<ListProductsParams, "sortBy" | "sortOrder">> = {
  recent: { sortBy: "createdAt", sortOrder: "desc" },
  "prix-asc": { sortBy: "price", sortOrder: "asc" },
  "prix-desc": { sortBy: "price", sortOrder: "desc" },
  millesime: { sortBy: "vintage", sortOrder: "desc" },
};

/** Paramètres de l'API produits correspondant à l'état d'URL du catalogue. */
export function toApiParams(params: CatalogParams): ListProductsParams {
  return {
    page: params.page,
    pageSize: CATALOG_PAGE_SIZE,
    search: params.q || undefined,
    category: params.type,
    region: params.region,
    priceMin: params.prixMin,
    priceMax: params.prixMax,
    ...SORTS[params.sort],
  };
}

/** Convertit une page de l'API ; les références hors périmètre sont écartées. */
export function toCatalogResult(page: {
  items: Parameters<typeof toCatalogProduct>[0][];
  total: number;
  page: number;
  totalPages: number;
}): CatalogResult {
  const items = page.items.filter(isEligibleProduct).map(toCatalogProduct);
  const hidden = page.items.length - items.length;
  return {
    items,
    total: Math.max(0, page.total - hidden),
    page: page.page,
    totalPages: Math.max(1, page.totalPages),
  };
}

export interface Facet {
  label: string;
  value: string;
}

/** Valeurs proposées dans la sidebar (vins et champagnes uniquement). */
export function getCatalogFacets(): { types: Facet[]; regions: Facet[] } {
  return {
    types: CATALOG_TYPES.map(({ value, label }) => ({ value, label })),
    regions: CATALOG_REGIONS.map((region) => ({ value: slugify(region), label: regionLabel(region) })),
  };
}
