import type { Product as ApiProduct } from "@/lib/api";
import { toCatalogProduct, type Product } from "@/lib/catalog/products";

/**
 * Références de test au format de l'API produits. Données de test
 * uniquement : l'application n'embarque plus de catalogue en dur.
 */
export function apiProduct(overrides: Partial<ApiProduct> = {}): ApiProduct {
  return {
    id: "00000000-0000-4000-8000-000000000001",
    name: "Château Pétrus",
    slug: "chateau-petrus-2018",
    description: "Pomerol de très grande garde.",
    price: 3200,
    images: [
      "https://images.unsplash.com/photo-test?crop=center",
      "https://images.unsplash.com/photo-test?crop=top",
      "https://images.unsplash.com/photo-test?crop=bottom",
    ],
    category: "vins",
    subcategory: "vins-rouges",
    brand: "Château Pétrus",
    volume: 750,
    alcoholPercentage: 14.5,
    vintage: "2018",
    region: "Bordeaux",
    stock: 2,
    isActive: true,
    createdAt: "2026-10-01T10:00:00.000Z",
    updatedAt: "2026-10-10T10:00:00.000Z",
    ...overrides,
  };
}

const FIXTURES: Record<string, Partial<ApiProduct>> = {
  "chateau-petrus-2018": {},
  "chateau-latour-2010": {
    id: "00000000-0000-4000-8000-000000000002",
    name: "Château Latour",
    slug: "chateau-latour-2010",
    brand: "Château Latour",
    price: 1200,
    vintage: "2010",
    stock: 1,
  },
  "chateau-cheval-blanc-2016": {
    id: "00000000-0000-4000-8000-000000000003",
    name: "Château Cheval Blanc",
    slug: "chateau-cheval-blanc-2016",
    brand: "Château Cheval Blanc",
    price: 680,
    vintage: "2016",
    stock: 4,
  },
  "krug-grande-cuvee-nv": {
    id: "00000000-0000-4000-8000-000000000004",
    name: "Krug Grande Cuvée",
    slug: "krug-grande-cuvee-nv",
    brand: "Krug",
    price: 220,
    category: "champagnes",
    subcategory: "champagnes-non-millesimes",
    vintage: "NV",
    region: "Champagne",
    alcoholPercentage: 12,
    stock: 3,
    images: [],
  },
};

/** Modèle d'affichage d'une référence de test, par slug. */
export function testProduct(slug: keyof typeof FIXTURES | string): Product {
  const overrides = FIXTURES[slug];
  if (!overrides) throw new Error(`Référence de test inconnue : ${slug}`);
  return toCatalogProduct(apiProduct(overrides));
}
