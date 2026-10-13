export interface FeaturedProduct {
  id: string;
  name: string;
  appellation: string;
  region: string;
  millesime: number;
  valeur: number;
  scoreConfiance: number;
  scoreLiquidite: number;
  description: string;
}

/** Bouteilles déjà présentées dans le dashboard, partagées avec les pages SEO. */
export const FEATURED_PRODUCTS: readonly FeaturedProduct[] = [
  {
    id: "chateau-margaux-2015",
    name: "Château Margaux",
    appellation: "Margaux",
    region: "Bordeaux",
    millesime: 2015,
    valeur: 890,
    scoreConfiance: 94,
    scoreLiquidite: 91,
    description:
      "Estimation et indicateurs de marché du Château Margaux 2015, Premier Grand Cru Classé de Bordeaux.",
  },
  {
    id: "dom-perignon-2012",
    name: "Dom Pérignon",
    appellation: "Champagne",
    region: "Champagne",
    millesime: 2012,
    valeur: 220,
    scoreConfiance: 91,
    scoreLiquidite: 85,
    description:
      "Estimation et indicateurs de marché du Dom Pérignon 2012, champagne millésimé de référence.",
  },
  {
    id: "petrus-2010",
    name: "Pétrus",
    appellation: "Pomerol",
    region: "Bordeaux",
    millesime: 2010,
    valeur: 3450,
    scoreConfiance: 96,
    scoreLiquidite: 93,
    description:
      "Estimation et indicateurs de marché du Pétrus 2010, vin emblématique de l’appellation Pomerol.",
  },
  {
    id: "romanee-conti-2016",
    name: "Romanée-Conti",
    appellation: "Vosne-Romanée",
    region: "Bourgogne",
    millesime: 2016,
    valeur: 12800,
    scoreConfiance: 89,
    scoreLiquidite: 72,
    description:
      "Estimation et indicateurs de marché de la Romanée-Conti 2016, grand cru de Bourgogne.",
  },
  {
    id: "opus-one-2018",
    name: "Opus One",
    appellation: "Napa Valley",
    region: "Californie",
    millesime: 2018,
    valeur: 420,
    scoreConfiance: 92,
    scoreLiquidite: 78,
    description:
      "Estimation et indicateurs de marché de l’Opus One 2018, cuvée iconique de la Napa Valley.",
  },
];

export function getFeaturedProduct(id: string): FeaturedProduct | undefined {
  return FEATURED_PRODUCTS.find((product) => product.id === id);
}
