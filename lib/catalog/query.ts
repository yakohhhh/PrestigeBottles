/**
 * Recherche, filtres, tri et pagination du catalogue (#27).
 *
 * Seule porte d'accès aux données pour la page `/products` : les paramètres
 * d'URL y sont validés puis appliqués. Async pour que le branchement de
 * l'API produits ne touche que ce fichier.
 */

import { getAllProducts, slugify, type Product } from "@/lib/catalog/products";

export const CATALOG_PAGE_SIZE = 12;

export const SORT_OPTIONS = [
  { value: "recent", label: "Nouveautés" },
  { value: "prix-asc", label: "Prix croissant" },
  { value: "prix-desc", label: "Prix décroissant" },
  { value: "populaire", label: "Popularité" },
] as const;

export type CatalogSort = (typeof SORT_OPTIONS)[number]["value"];

export interface CatalogParams {
  q: string;
  couleurs: string[];
  regions: string[];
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

function toArray(value: string | string[] | undefined): string[] {
  if (value === undefined) return [];
  return Array.isArray(value) ? value : [value];
}

function toPositiveNumber(value: string | string[] | undefined): number | undefined {
  const raw = toArray(value)[0];
  if (!raw) return undefined;
  const number = Number(raw);
  return Number.isFinite(number) && number >= 0 ? number : undefined;
}

/** Les paramètres viennent de l'URL : toute valeur inconnue est ignorée. */
export function parseCatalogParams(searchParams: RawSearchParams): CatalogParams {
  const sort = toArray(searchParams.sort)[0];
  const page = Math.floor(Number(toArray(searchParams.page)[0]));

  return {
    q: (toArray(searchParams.q)[0] ?? "").trim().slice(0, 100),
    couleurs: toArray(searchParams.couleur).map(slugify),
    regions: toArray(searchParams.region).map(slugify),
    prixMin: toPositiveNumber(searchParams.prixMin),
    prixMax: toPositiveNumber(searchParams.prixMax),
    sort: SORT_OPTIONS.some((option) => option.value === sort) ? (sort as CatalogSort) : "recent",
    page: Number.isFinite(page) && page > 0 ? page : 1,
  };
}

// shortcut: les mocks portent un libellé relatif (« Il y a 2j »), l'API #26 renverra une date ISO à trier directement.
function ageInDays(dateAjout: string): number {
  const match = /(\d+)\s*(j|sem)/.exec(dateAjout);
  if (!match) return Number.POSITIVE_INFINITY;
  return Number(match[1]) * (match[2] === "sem" ? 7 : 1);
}

const COMPARATORS: Record<CatalogSort, (a: Product, b: Product) => number> = {
  recent: (a, b) => ageInDays(a.dateAjout) - ageInDays(b.dateAjout),
  "prix-asc": (a, b) => a.prix - b.prix,
  "prix-desc": (a, b) => b.prix - a.prix,
  populaire: (a, b) => b.vues - a.vues,
};

export function matchesSearch(product: Product, q: string): boolean {
  const needle = slugify(q);
  return !needle || slugify(`${product.nom} ${product.appellation}`).includes(needle);
}

// shortcut: filtrage en mémoire sur les mocks #28, brancher GET /api/products (#26) ici.
export async function queryProducts(params: CatalogParams): Promise<CatalogResult> {
  const items = getAllProducts()
    .filter(
      (product) =>
        matchesSearch(product, params.q) &&
        (params.couleurs.length === 0 || params.couleurs.includes(slugify(product.couleur))) &&
        (params.regions.length === 0 || params.regions.includes(slugify(product.region))) &&
        (params.prixMin === undefined || product.prix >= params.prixMin) &&
        (params.prixMax === undefined || product.prix <= params.prixMax),
    )
    .sort(COMPARATORS[params.sort]);

  const totalPages = Math.max(1, Math.ceil(items.length / CATALOG_PAGE_SIZE));
  const page = Math.min(params.page, totalPages);
  const start = (page - 1) * CATALOG_PAGE_SIZE;

  return {
    items: items.slice(start, start + CATALOG_PAGE_SIZE),
    total: items.length,
    page,
    totalPages,
  };
}

export interface Facet {
  label: string;
  value: string;
  count: number;
}

function facet(values: string[]): Facet[] {
  const counts = new Map<string, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return [...counts].map(([label, count]) => ({ label, value: slugify(label), count }));
}

/** Valeurs proposées dans la sidebar, avec leur volume sur tout le catalogue. */
export function getCatalogFacets(): { couleurs: Facet[]; regions: Facet[] } {
  const products = getAllProducts();
  return {
    couleurs: facet(products.map((product) => product.couleur)),
    regions: facet(products.map((product) => product.region)),
  };
}
