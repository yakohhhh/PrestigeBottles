/**
 * Source unique du catalogue produit (#28).
 *
 * Les annonces vivaient en dur dans la page marketplace ; elles sont
 * remontées ici pour que la page marketplace et la fiche produit
 * `/products/[slug]` lisent les mêmes données. Le panier (#29) s'appuiera
 * sur le même type `Product`.
 *
 * Les données restent des mocks : il n'existe pas encore d'endpoint
 * catalogue côté NestJS. Les accesseurs sont volontairement synchrones et
 * sans I/O pour rester utilisables depuis `generateStaticParams`.
 */

import type { Region } from "@/lib/api";

export type WineCouleur = "Rouge" | "Blanc" | "Rosé" | "Effervescent";
export type ProductBadge = "Nouveau" | "Rare" | "Premium";

export interface ProductImage {
  src: string;
  alt: string;
}

export interface ProductCaracteristiques {
  cepage: string;
  contenance: string;
  degre: string;
  apogee: string;
  format: string;
  conservation: string;
}

export interface Product {
  id: string;
  /** Identifiant d'URL stable, dérivé du nom et du millésime. */
  slug: string;
  nom: string;
  appellation: string;
  region: Region;
  millesime: string;
  couleur: WineCouleur;
  prix: number;
  quantite: number;
  scoreConfiance: number;
  vendeur: string;
  vendeurVerifie: boolean;
  description?: string;
  tendance12m: number;
  badge?: ProductBadge;
  favoris: number;
  vues: number;
  dateAjout: string;
  images: ProductImage[];
  caracteristiques: ProductCaracteristiques;
}

/** Une annonce telle que saisie ; le slug, les visuels et les
 *  caractéristiques sont complétés par `toProduct`. */
type RawProduct = Omit<Product, "slug" | "images" | "caracteristiques"> & {
  caracteristiques?: Partial<ProductCaracteristiques>;
};

// ---------------------------------------------------------------------------
// Slug
// ---------------------------------------------------------------------------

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

function buildSlug(nom: string, millesime: string): string {
  return slugify(`${nom} ${millesime}`);
}

// ---------------------------------------------------------------------------
// Visuels
// ---------------------------------------------------------------------------

/**
 * Placeholder : trois cadrages d'une même photo libre de droits, le temps
 * que les visuels produits réels soient fournis. L'hôte est déjà autorisé
 * dans `images.remotePatterns` (next.config.ts).
 */
const PLACEHOLDER_PHOTO = "https://images.unsplash.com/photo-1510812431401-41d2bd2722f3";

const PLACEHOLDER_FRAMES = [
  { params: "q=80&w=1200&auto=format&fit=crop&crop=center", vue: "vue d'ensemble" },
  { params: "q=80&w=1200&auto=format&fit=crop&crop=top", vue: "détail de l'étiquette" },
  { params: "q=80&w=1200&auto=format&fit=crop&crop=bottom", vue: "détail du culot" },
] as const;

function buildImages(nom: string, millesime: string): ProductImage[] {
  return PLACEHOLDER_FRAMES.map((frame) => ({
    src: `${PLACEHOLDER_PHOTO}?${frame.params}`,
    alt: `${nom} ${millesime} — ${frame.vue}`,
  }));
}

// ---------------------------------------------------------------------------
// Caractéristiques
// ---------------------------------------------------------------------------

const CEPAGES: Record<string, string> = {
  "Bordeaux|Rouge": "Merlot, Cabernet Sauvignon, Cabernet Franc",
  "Bordeaux|Blanc": "Sémillon, Sauvignon Blanc",
  "Bourgogne|Rouge": "Pinot Noir",
  "Bourgogne|Blanc": "Chardonnay",
  "Champagne|Effervescent": "Chardonnay, Pinot Noir, Pinot Meunier",
  "Rhone|Rouge": "Syrah",
};

const DEGRES: Record<WineCouleur, string> = {
  Rouge: "13,5 % vol.",
  Blanc: "13 % vol.",
  Rosé: "12,5 % vol.",
  Effervescent: "12,5 % vol.",
};

/** Fenêtre de dégustation indicative, en années après le millésime. */
const APOGEE_ANNEES: Record<WineCouleur, [number, number]> = {
  Rouge: [8, 25],
  Blanc: [5, 15],
  Rosé: [1, 4],
  Effervescent: [5, 20],
};

function buildApogee(millesime: string, couleur: WineCouleur): string {
  const annee = Number.parseInt(millesime, 10);
  if (!Number.isFinite(annee)) {
    // Champagne non millésimé : pas de fenêtre calculable.
    return "Prêt à boire";
  }
  const [debut, fin] = APOGEE_ANNEES[couleur];
  return `${annee + debut} – ${annee + fin}`;
}

function buildCaracteristiques(raw: RawProduct): ProductCaracteristiques {
  return {
    cepage: CEPAGES[`${raw.region}|${raw.couleur}`] ?? "Assemblage du domaine",
    contenance: "75 cl",
    degre: DEGRES[raw.couleur],
    apogee: buildApogee(raw.millesime, raw.couleur),
    format: "Bouteille",
    conservation: "Cave climatisée, 12 °C, hygrométrie 70 %",
    ...raw.caracteristiques,
  };
}

// ---------------------------------------------------------------------------
// Données
// ---------------------------------------------------------------------------

const RAW_PRODUCTS: RawProduct[] = [
  {
    id: "ml-1",
    nom: "Château Pétrus",
    appellation: "Pomerol",
    region: "Bordeaux",
    millesime: "2018",
    couleur: "Rouge",
    prix: 3200,
    quantite: 2,
    scoreConfiance: 97,
    vendeur: "Cabinet Moreau",
    vendeurVerifie: true,
    tendance12m: 12.4,
    favoris: 24,
    vues: 312,
    dateAjout: "Il y a 2j",
    badge: "Premium",
  },
  {
    id: "ml-2",
    nom: "Château Margaux",
    appellation: "Margaux 1er GCC",
    region: "Bordeaux",
    millesime: "2015",
    couleur: "Rouge",
    prix: 890,
    quantite: 3,
    scoreConfiance: 96,
    vendeur: "Succession Dupont",
    vendeurVerifie: true,
    tendance12m: 15.1,
    favoris: 18,
    vues: 187,
    dateAjout: "Il y a 3j",
  },
  {
    id: "ml-3",
    nom: "Château Latour",
    appellation: "Pauillac 1er GCC",
    region: "Bordeaux",
    millesime: "2010",
    couleur: "Rouge",
    prix: 1200,
    quantite: 1,
    scoreConfiance: 98,
    vendeur: "Heritage Wines",
    vendeurVerifie: true,
    tendance12m: 18.5,
    favoris: 31,
    vues: 498,
    dateAjout: "Il y a 1j",
    badge: "Rare",
  },
  {
    id: "ml-4",
    nom: "Château Cheval Blanc",
    appellation: "Saint-Émilion GCC",
    region: "Bordeaux",
    millesime: "2016",
    couleur: "Rouge",
    prix: 680,
    quantite: 4,
    scoreConfiance: 95,
    vendeur: "Succession Renard",
    vendeurVerifie: true,
    tendance12m: 14.8,
    favoris: 11,
    vues: 142,
    dateAjout: "Il y a 5j",
    description: "Conservation parfaite en cave climatisée.",
  },
  {
    id: "ml-5",
    nom: "Château d'Yquem",
    appellation: "Sauternes 1er CC Sup.",
    region: "Bordeaux",
    millesime: "2015",
    couleur: "Blanc",
    prix: 520,
    quantite: 3,
    scoreConfiance: 96,
    vendeur: "Vins & Patrimoine",
    vendeurVerifie: true,
    tendance12m: 11.3,
    favoris: 9,
    vues: 95,
    dateAjout: "Il y a 6j",
    description: "Millésime exceptionnel, note Parker 99.",
    caracteristiques: { cepage: "Sémillon, Sauvignon Blanc, Muscadelle", apogee: "2025 – 2065" },
  },
  {
    id: "ml-6",
    nom: "Romanée-Conti",
    appellation: "Vosne-Romanée Grand Cru",
    region: "Bourgogne",
    millesime: "2019",
    couleur: "Rouge",
    prix: 14500,
    quantite: 1,
    scoreConfiance: 99,
    vendeur: "Cabinet Moreau",
    vendeurVerifie: true,
    tendance12m: 18.2,
    favoris: 41,
    vues: 621,
    dateAjout: "Il y a 1j",
    badge: "Premium",
    description: "Provenance vérifiée, caisse bois d'origine.",
  },
  {
    id: "ml-7",
    nom: "Chambolle-Musigny",
    appellation: "1er Cru Les Amoureuses",
    region: "Bourgogne",
    millesime: "2020",
    couleur: "Rouge",
    prix: 340,
    quantite: 6,
    scoreConfiance: 88,
    vendeur: "Thomas Bernier",
    vendeurVerifie: false,
    tendance12m: 6.3,
    favoris: 4,
    vues: 58,
    dateAjout: "Il y a 4j",
    badge: "Nouveau",
  },
  {
    id: "ml-8",
    nom: "Montrachet Grand Cru",
    appellation: "Puligny-Montrachet GC",
    region: "Bourgogne",
    millesime: "2021",
    couleur: "Blanc",
    prix: 890,
    quantite: 2,
    scoreConfiance: 94,
    vendeur: "Estate Cellars",
    vendeurVerifie: true,
    tendance12m: 9.7,
    favoris: 15,
    vues: 203,
    dateAjout: "Il y a 2j",
  },
  {
    id: "ml-9",
    nom: "Gevrey-Chambertin",
    appellation: "1er Cru Les Cazetiers",
    region: "Bourgogne",
    millesime: "2018",
    couleur: "Rouge",
    prix: 420,
    quantite: 3,
    scoreConfiance: 90,
    vendeur: "Succession Martin",
    vendeurVerifie: false,
    tendance12m: 8.1,
    favoris: 6,
    vues: 74,
    dateAjout: "Il y a 1sem",
  },
  {
    id: "ml-10",
    nom: "Dom Pérignon",
    appellation: "Champagne",
    region: "Champagne",
    millesime: "2013",
    couleur: "Effervescent",
    prix: 185,
    quantite: 6,
    scoreConfiance: 92,
    vendeur: "Vins & Patrimoine",
    vendeurVerifie: true,
    tendance12m: 7.1,
    favoris: 8,
    vues: 112,
    dateAjout: "Il y a 3j",
  },
  {
    id: "ml-11",
    nom: "Krug Grande Cuvée",
    appellation: "Champagne Brut",
    region: "Champagne",
    millesime: "NV",
    couleur: "Effervescent",
    prix: 220,
    quantite: 3,
    scoreConfiance: 91,
    vendeur: "Jean-Pierre L.",
    vendeurVerifie: false,
    tendance12m: 5.8,
    favoris: 5,
    vues: 67,
    dateAjout: "Il y a 5j",
    badge: "Nouveau",
  },
  {
    id: "ml-12",
    nom: "Cristal Roederer",
    appellation: "Champagne Brut",
    region: "Champagne",
    millesime: "2014",
    couleur: "Effervescent",
    prix: 280,
    quantite: 4,
    scoreConfiance: 93,
    vendeur: "Cabinet Moreau",
    vendeurVerifie: true,
    tendance12m: 9.4,
    favoris: 12,
    vues: 156,
    dateAjout: "Il y a 4j",
  },
  {
    id: "ml-13",
    nom: "Hermitage La Chapelle",
    appellation: "Hermitage AC",
    region: "Rhone",
    millesime: "2017",
    couleur: "Rouge",
    prix: 450,
    quantite: 2,
    scoreConfiance: 89,
    vendeur: "Heritage Wines",
    vendeurVerifie: true,
    tendance12m: 6.7,
    favoris: 7,
    vues: 89,
    dateAjout: "Il y a 6j",
  },
  {
    id: "ml-14",
    nom: "Côte-Rôtie La Turque",
    appellation: "Côte-Rôtie AC",
    region: "Rhone",
    millesime: "2019",
    couleur: "Rouge",
    prix: 380,
    quantite: 3,
    scoreConfiance: 87,
    vendeur: "Thomas Bernier",
    vendeurVerifie: false,
    tendance12m: 5.2,
    favoris: 3,
    vues: 45,
    dateAjout: "Il y a 1sem",
  },
  {
    id: "ml-15",
    nom: "Opus One",
    appellation: "Napa Valley",
    region: "Autre",
    millesime: "2020",
    couleur: "Rouge",
    prix: 395,
    quantite: 3,
    scoreConfiance: 91,
    vendeur: "Estate Cellars",
    vendeurVerifie: false,
    tendance12m: 5.3,
    favoris: 6,
    vues: 78,
    dateAjout: "Il y a 3j",
    caracteristiques: { cepage: "Cabernet Sauvignon, Petit Verdot, Merlot" },
  },
  {
    id: "ml-16",
    nom: "Sassicaia",
    appellation: "Bolgheri Sassicaia DOC",
    region: "Autre",
    millesime: "2019",
    couleur: "Rouge",
    prix: 270,
    quantite: 5,
    scoreConfiance: 88,
    vendeur: "Estate Cellars",
    vendeurVerifie: false,
    tendance12m: 4.2,
    favoris: 2,
    vues: 34,
    dateAjout: "Il y a 2sem",
    badge: "Nouveau",
    caracteristiques: { cepage: "Cabernet Sauvignon, Cabernet Franc" },
  },
  {
    id: "ml-17",
    nom: "Penfolds Grange",
    appellation: "Barossa Valley SA",
    region: "Autre",
    millesime: "2016",
    couleur: "Rouge",
    prix: 650,
    quantite: 2,
    scoreConfiance: 90,
    vendeur: "Succession Dupont",
    vendeurVerifie: true,
    tendance12m: 10.1,
    favoris: 14,
    vues: 178,
    dateAjout: "Il y a 4j",
    badge: "Rare",
    caracteristiques: { cepage: "Shiraz, Cabernet Sauvignon" },
  },
  {
    id: "ml-18",
    nom: "Screaming Eagle",
    appellation: "Napa Valley Cabernet",
    region: "Autre",
    millesime: "2018",
    couleur: "Rouge",
    prix: 2800,
    quantite: 1,
    scoreConfiance: 95,
    vendeur: "Heritage Wines",
    vendeurVerifie: true,
    tendance12m: 16.3,
    favoris: 33,
    vues: 445,
    dateAjout: "Il y a 2j",
    badge: "Rare",
    caracteristiques: { cepage: "Cabernet Sauvignon" },
  },
];

function toProduct(raw: RawProduct): Product {
  // `caracteristiques` est systématiquement réécrit ci-dessous : l'éventuelle
  // surcharge partielle est fusionnée avec les valeurs par défaut.
  return {
    ...raw,
    slug: buildSlug(raw.nom, raw.millesime),
    images: buildImages(raw.nom, raw.millesime),
    caracteristiques: buildCaracteristiques(raw),
  };
}

export const PRODUCTS: Product[] = RAW_PRODUCTS.map(toProduct);

// ---------------------------------------------------------------------------
// Accesseurs
// ---------------------------------------------------------------------------

export function getAllProducts(): Product[] {
  return PRODUCTS;
}

export function getProductBySlug(slug: string): Product | undefined {
  return PRODUCTS.find((product) => product.slug === slug);
}

/**
 * Suggestions pour la section « Produits similaires ».
 *
 * Deux rangs, le produit courant toujours exclu : d'abord la même région,
 * puis, s'il en manque, la même couleur. Chaque rang est classé par écart
 * de prix croissant — sans ça, une bouteille à 450 € se voyait proposer un
 * Pétrus à 3 200 € simplement parce qu'il arrive en tête des données.
 */
export function getSimilarProducts(slug: string, limit = 4): Product[] {
  const reference = getProductBySlug(slug);
  if (!reference) {
    return [];
  }

  const byPriceProximity = (a: Product, b: Product) =>
    Math.abs(a.prix - reference.prix) - Math.abs(b.prix - reference.prix);

  const others = PRODUCTS.filter((product) => product.slug !== slug);
  const sameRegion = others
    .filter((product) => product.region === reference.region)
    .sort(byPriceProximity);
  const sameCouleur = others
    .filter(
      (product) => product.region !== reference.region && product.couleur === reference.couleur,
    )
    .sort(byPriceProximity);

  return [...sameRegion, ...sameCouleur].slice(0, limit);
}

/** Catégorie utilisée par le fil d'ariane de la fiche produit. */
export function getProductCategory(product: Product): { label: string; slug: string } {
  return { label: product.region, slug: slugify(product.region) };
}
