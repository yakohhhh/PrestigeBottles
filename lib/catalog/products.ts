/**
 * Modèle d'affichage du catalogue (#26, #28).
 *
 * Les références viennent de l'API produits (`GET /products`) ; ce module
 * les convertit en un modèle commun à la grille, à la fiche produit, aux
 * données structurées et au panier. Aucune donnée en dur : le catalogue ne
 * contient que ce que la base expose.
 *
 * Périmètre du site : vins et champagnes uniquement, à partir de 50 €.
 */

import { MIN_PRICE_EUR, type Product as ApiProduct, type Region } from "@/lib/api";

/** Catégories racines vendues sur le site (les spiritueux en sont exclus). */
export const CATALOG_ROOT_CATEGORIES = ["vins", "champagnes"] as const;

/** Types proposés dans les filtres : slug de catégorie → libellé. */
export const CATALOG_TYPES = [
  { value: "vins-rouges", label: "Vins rouges" },
  { value: "vins-blancs", label: "Vins blancs" },
  { value: "vins-liquoreux", label: "Vins liquoreux" },
  { value: "champagnes", label: "Champagnes" },
] as const;

export const CATALOG_REGIONS: readonly Region[] = [
  "Bordeaux",
  "Bourgogne",
  "Champagne",
  "Rhone",
  "Loire",
  "Alsace",
  "Languedoc",
  "Provence",
  "Autre",
];

export const REGION_DISPLAY: Record<string, string> = {
  Rhone: "Vallée du Rhône",
  Autre: "Autres régions",
};

export interface ProductImage {
  src: string;
  alt: string;
}

export interface ProductCaracteristiques {
  producteur: string;
  type: string;
  millesime: string;
  contenance: string;
  degre: string;
  format: string;
}

export interface Product {
  id: string;
  /** Identifiant d'URL stable (`/products/[slug]`). */
  slug: string;
  nom: string;
  /** Producteur ou maison (château, domaine, maison de champagne…). */
  producteur: string;
  region: Region;
  /** Millésime sur 4 chiffres ou `NV`. */
  millesime: string;
  /** Libellé du type de vin (« Vins rouges », « Champagnes »…). */
  type: string;
  /** Slug de la catégorie la plus précise (sous-catégorie si renseignée). */
  categorie: string;
  /** Prix TTC en euros. */
  prix: number;
  /** Prix barré, s'il existe. */
  prixBarre?: number;
  /** Stock disponible. */
  quantite: number;
  description: string;
  /** Visuels fournis par le catalogue ; vide quand aucune photo n'est disponible. */
  images: ProductImage[];
  caracteristiques: ProductCaracteristiques;
  createdAt: string;
  updatedAt: string;
}

/**
 * Normalise un libellé en segment d'URL : accents retirés, minuscules,
 * séparateurs réduits à un tiret. `Château Pétrus` → `chateau-petrus`.
 */
export function slugify(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function regionLabel(region: string): string {
  return REGION_DISPLAY[region] ?? region;
}

/** Libellé du type à partir des catégories de la référence. */
export function typeLabel(category: string, subcategory?: string): string {
  const match = CATALOG_TYPES.find((type) => type.value === subcategory || type.value === category);
  if (match) return match.label;
  if (subcategory?.startsWith("champagnes") || category === "champagnes") return "Champagnes";
  return "Vins";
}

function formatVolume(volume: number): string {
  if (volume >= 1000) return `${(volume / 1000).toLocaleString("fr-FR")} l`;
  return `${volume / 10} cl`;
}

function formatName(volume: number): string {
  if (volume <= 375) return "Demi-bouteille";
  if (volume <= 750) return "Bouteille";
  if (volume <= 1500) return "Magnum";
  if (volume <= 3000) return "Double magnum";
  if (volume <= 4500) return "Réhoboam";
  if (volume <= 6000) return "Mathusalem";
  return "Grand format";
}

/** Une référence relève du site : vin ou champagne, au moins 50 €. */
export function isEligibleProduct(product: Pick<ApiProduct, "category" | "price">): boolean {
  return (
    (CATALOG_ROOT_CATEGORIES as readonly string[]).includes(product.category) &&
    product.price >= MIN_PRICE_EUR
  );
}

/** Convertit une référence de l'API en modèle d'affichage. */
export function toCatalogProduct(product: ApiProduct): Product {
  const millesime = product.vintage;
  const type = typeLabel(product.category, product.subcategory);
  return {
    id: product.id,
    slug: product.slug,
    nom: product.name,
    producteur: product.brand,
    region: product.region,
    millesime,
    type,
    categorie: product.subcategory ?? product.category,
    prix: product.price,
    prixBarre: product.compareAtPrice,
    quantite: product.stock,
    description: product.description,
    images: product.images.map((src, index) => ({
      src,
      alt: `${product.name} ${millesime === "NV" ? "non millésimé" : millesime}${index > 0 ? ` — vue ${index + 1}` : ""}`,
    })),
    caracteristiques: {
      producteur: product.brand,
      type,
      millesime: millesime === "NV" ? "Non millésimé" : millesime,
      contenance: formatVolume(product.volume),
      degre: `${product.alcoholPercentage.toLocaleString("fr-FR")} % vol.`,
      format: formatName(product.volume),
    },
    createdAt: product.createdAt,
    updatedAt: product.updatedAt,
  };
}

/** Catégorie utilisée par le fil d'ariane de la fiche produit. */
export function getProductCategory(product: Product): { label: string; slug: string } {
  return { label: regionLabel(product.region), slug: slugify(product.region) };
}

/** Hôtes servis par l'optimiseur d'images (voir `images.remotePatterns`). */
const OPTIMIZED_HOSTS = new Set(["images.unsplash.com", "assets.aceternity.com"]);

/** Une image d'un autre hôte (stockage Supabase…) est servie telle quelle. */
export function canOptimizeImage(src: string): boolean {
  if (src.startsWith("/")) return true;
  try {
    return OPTIMIZED_HOSTS.has(new URL(src).hostname);
  } catch {
    return false;
  }
}
