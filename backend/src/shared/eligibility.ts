/**
 * Périmètre du site : vins et champagnes uniquement, 50 € minimum par
 * bouteille (équivalent 75 cl). Même règle que la base (domaine SQL
 * `prix_eligible`, contrainte `products_vins_champagnes`) : modifier les deux
 * ensemble.
 */
export const MIN_BOTTLE_PRICE_EUR = 50;

export const WINE_TYPES = [
  'vin_rouge',
  'vin_blanc',
  'vin_rose',
  'vin_liquoreux',
  'vin_effervescent',
  'champagne',
  // Vin muté / fortifié (Jerez, porto, madère) : un vin, pas un spiritueux.
  'vin_mute',
] as const;
export type WineType = (typeof WINE_TYPES)[number];

/** Catégories racines autorisées au catalogue. */
export const ELIGIBLE_ROOT_CATEGORIES = ['vins', 'champagnes'] as const;

/** Volume de chaque format, et son équivalent en bouteilles 75 cl. */
export const FORMAT_VOLUMES_ML = {
  'demi-bouteille': 375,
  bouteille: 750,
  magnum: 1500,
  'double-magnum': 3000,
  jeroboam: 4500,
  rehoboam: 4500,
  mathusalem: 6000,
  imperiale: 6000,
} as const;
export type BottleFormatName = keyof typeof FORMAT_VOLUMES_ML;

export function bottleEquivalents(format: BottleFormatName): number {
  return FORMAT_VOLUMES_ML[format] / 750;
}

/** Format le plus proche d'un volume en millilitres (0,75 L → bouteille). */
export function formatFromVolume(volumeMl: number): BottleFormatName {
  let best: BottleFormatName = 'bouteille';
  let bestGap = Number.POSITIVE_INFINITY;
  for (const [name, ml] of Object.entries(FORMAT_VOLUMES_ML) as [BottleFormatName, number][]) {
    const gap = Math.abs(ml - volumeMl);
    if (gap < bestGap) {
      best = name;
      bestGap = gap;
    }
  }
  return best;
}

/** Prix ramené à une bouteille 75 cl. */
export function pricePer75cl(priceEur: number, format: BottleFormatName = 'bouteille'): number {
  return Math.round((priceEur / bottleEquivalents(format)) * 100) / 100;
}

export function isEligiblePrice(priceEur75cl: number | null | undefined): boolean {
  return typeof priceEur75cl === 'number' && Number.isFinite(priceEur75cl) && priceEur75cl >= MIN_BOTTLE_PRICE_EUR;
}

// Vocabulaire espagnol : ron (rhum), orujo (marc), pacharán, aguardiente ;
// le « brandy de Jerez » est couvert par « brandy ».
const SPIRIT_PATTERN =
  /\b(whisk(e)?y|bourbon|scotch|single malt|cognac|armagnac|calvados|rhum|rum|ron|vodka|gin|tequila|mezcal|brandy|eau[- ]de[- ]vie|liqueur|grappa|pisco|sake|baijiu|absinthe|orujo|pacharan|aguardiente)\b/i;

/**
 * Libellé de spiritueux (whisky, cognac, rhum, ron, orujo…) : exclu du site.
 * Les vins mutés (Jerez, porto, vin doux naturel) et liquoreux (sauternes)
 * restent des vins.
 */
export function looksLikeSpirit(label: string): boolean {
  return SPIRIT_PATTERN.test(label.normalize('NFD').replace(/[̀-ͯ]/g, ''));
}

export type EligibilityRejection = 'spiritueux' | 'prix_inferieur_seuil' | 'prix_invalide';

/** Raison d'exclusion d'une bouteille ou d'une observation, ou `null` si elle est éligible. */
export function eligibilityRejection(input: { label: string; priceEur75cl: number }): EligibilityRejection | null {
  if (looksLikeSpirit(input.label)) return 'spiritueux';
  if (!Number.isFinite(input.priceEur75cl) || input.priceEur75cl <= 0) return 'prix_invalide';
  if (input.priceEur75cl < MIN_BOTTLE_PRICE_EUR) return 'prix_inferieur_seuil';
  return null;
}
