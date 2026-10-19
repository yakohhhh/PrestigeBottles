import type { CanonicalObservation } from '../market-data/canonical';
import type { EstimateConfidenceLevel, ExplainableEstimate, ExplainableEstimateBasis } from '../market-data/contract';
import { MIN_COMPARABLES, RECENCY_HALF_LIFE_DAYS, weightedQuantile } from './market-valuation.service';

/**
 * Estimation simple et explicable d'un vin × millésime (docs/pipeline-donnees.md,
 * « Estimation explicable »). Fonction pure : mêmes observations + même `now`
 * ⇒ même résultat, au caractère près.
 *
 * 1. Observations exploitables : prix net comparable connu (€ TTC / 75 cl),
 *    datées d'au plus 3 ans (et pas dans le futur).
 * 2. Base : ≥ 3 ventes conclues → `ventes-conclues` (une cote) ; sinon ≥ 2 prix
 *    de détail → `prix-de-detail` (un repère, jamais une valeur de revente) ;
 *    sinon `donnees-insuffisantes` (aucun chiffre). Offres et annonces : jamais.
 * 3. Poids : 0,5^(âge en jours / 365) × (1 en 75 cl, 0,7 pour un autre format).
 * 4. Fourchette : quantiles pondérés P25 / médiane / P75.
 * 5. Confiance 0-100 : volume, indépendance, fraîcheur, dispersion, nature (barème ci-dessous).
 */

export const EXPLAINABLE_METHOD_VERSION = 'explicable-v1';
/** Ventes conclues minimales pour une cote (règle produit, identique à la synthèse). */
export const MIN_REALIZED_SALES = MIN_COMPARABLES;
/** Prix de détail minimaux pour un repère « prix de détail ». */
export const MIN_RETAIL_PRICES = 2;
/** Observations plus anciennes écartées (3 ans, comme la synthèse de marché). */
export const ESTIMATE_LOOKBACK_DAYS = 3 * 365;
/** Poids d'un format autre que la bouteille 75 cl (marché distinct). */
export const NON_STANDARD_FORMAT_WEIGHT = 0.7;
/** Plafonds de confiance : un prix de détail n'atteint jamais « élevée ». */
export const RETAIL_CONFIDENCE_CAP = 60;
export const INSUFFICIENT_CONFIDENCE_CAP = 20;

const DAY = 86_400_000;

export type EstimateInput = Pick<
  CanonicalObservation,
  'sourceId' | 'nature' | 'netComparableEur75cl' | 'observedAt' | 'format' | 'venue' | 'buyerPremium'
>;

interface Weighted {
  observation: EstimateInput;
  value: number;
  ageDays: number;
  weight: number;
  day: string;
}

/** « 1 234,50 € » : séparateurs fixes (pas d'Intl), pour un texte reproductible. */
export function formatEuro(value: number): string {
  const [whole, decimals] = Math.abs(value).toFixed(2).split('.');
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return `${value < 0 ? '-' : ''}${grouped},${decimals} €`;
}

function decimal(value: number, digits: number): string {
  return value.toFixed(digits).replace('.', ',');
}

function plural(count: number, singular: string, pluralForm = `${singular}s`): string {
  return `${count} ${count > 1 ? pluralForm : singular}`;
}

function median(values: number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function distinctVenues(list: Weighted[]): number {
  return new Set(list.map((w) => w.observation.venue?.trim().toLowerCase()).filter((v): v is string => Boolean(v))).size;
}

export interface ConfidenceInputs {
  basis: ExplainableEstimateBasis;
  count: number;
  sources: number;
  venues: number;
  medianAgeDays: number | null;
  dispersion: number | null;
  unknownPremiums: number;
}

/**
 * Barème de confiance (0-100), uniquement fondé sur les données :
 * - volume (≤ 30) : 1 → 4, 2 → 8, 3-4 → 16, 5-9 → 24, ≥ 10 → 30 ;
 * - indépendance (≤ 25) : sources distinctes 1 → 4, 2 → 10, ≥ 3 → 15, plus
 *   lieux distincts 2 → +3, 3-4 → +6, ≥ 5 → +10 (des prix d'un seul magasin
 *   se recoupent peu) ;
 * - fraîcheur (≤ 20), âge médian : ≤ 90 j → 20, ≤ 180 → 15, ≤ 365 → 10, ≤ 730 → 5 ;
 * - dispersion (≤ 15), (P75 − P25) / médiane, seulement avec ≥ 3 observations
 *   d'au moins 2 lieux : ≤ 10 % → 15, ≤ 25 % → 10, ≤ 50 % → 5 ;
 * - nature (≤ 10) : ventes conclues → 10 ;
 * - − 5 si des prix marteau n'ont pas de frais acheteur connus.
 * Plafonds : 60 pour un repère « prix de détail » (jamais « élevée »), 20 sans
 * données suffisantes. Niveau : ≥ 70 élevée, ≥ 45 moyenne, sinon faible.
 */
export function explainableConfidence(input: ConfidenceInputs): { score: number; level: EstimateConfidenceLevel; reasons: string[] } {
  const reasons: string[] = [];
  let score = 0;

  const n = input.count;
  const volume = n >= 10 ? 30 : n >= 5 ? 24 : n >= 3 ? 16 : n === 2 ? 8 : n === 1 ? 4 : 0;
  score += volume;
  reasons.push(`Volume : ${plural(n, 'observation retenue', 'observations retenues')} (+${volume}/30)`);

  const sourcePoints = input.sources >= 3 ? 15 : input.sources === 2 ? 10 : input.sources === 1 ? 4 : 0;
  const venuePoints = input.venues >= 5 ? 10 : input.venues >= 3 ? 6 : input.venues === 2 ? 3 : 0;
  score += sourcePoints + venuePoints;
  reasons.push(
    `Indépendance : ${plural(input.sources, 'source')}, ${plural(input.venues, 'lieu distinct', 'lieux distincts')} (+${sourcePoints + venuePoints}/25)` +
      (input.sources <= 1 ? ' — pas de recoupement entre sources' : ''),
  );

  const age = input.medianAgeDays;
  const freshness = age === null ? 0 : age <= 90 ? 20 : age <= 180 ? 15 : age <= 365 ? 10 : age <= 730 ? 5 : 0;
  score += freshness;
  reasons.push(age === null ? 'Fraîcheur : aucune observation datée (+0/20)' : `Fraîcheur : âge médian ${Math.round(age)} j (+${freshness}/20)`);

  const d = input.dispersion;
  const measurable = n >= 3 && input.venues >= 2 && d !== null;
  const dispersion = !measurable ? 0 : d <= 0.1 ? 15 : d <= 0.25 ? 10 : d <= 0.5 ? 5 : 0;
  score += dispersion;
  reasons.push(
    measurable
      ? `Dispersion : (P75 − P25) / médiane = ${decimal(d * 100, 0)} % (+${dispersion}/15)`
      : n < 3
        ? 'Dispersion : non mesurable sous 3 observations (+0/15)'
        : 'Dispersion : non significative, un seul lieu de relevé (+0/15)',
  );

  const nature = input.basis === 'ventes-conclues' ? 10 : 0;
  score += nature;
  reasons.push(
    input.basis === 'ventes-conclues'
      ? 'Nature : ventes conclues, prix réellement payés (+10/10)'
      : input.basis === 'prix-de-detail'
        ? 'Nature : prix de détail en magasin, pas une valeur de revente (+0/10)'
        : 'Nature : données insuffisantes (+0/10)',
  );

  if (input.unknownPremiums > 0) {
    score -= 5;
    reasons.push(`${plural(input.unknownPremiums, 'prix marteau')} sans frais acheteur connus : borne basse (−5)`);
  }

  score = Math.max(0, Math.min(100, score));
  if (input.basis === 'prix-de-detail' && score > RETAIL_CONFIDENCE_CAP) {
    score = RETAIL_CONFIDENCE_CAP;
    reasons.push(`Plafond ${RETAIL_CONFIDENCE_CAP}/100 : un prix de détail n'est jamais une cote`);
  }
  if (input.basis === 'donnees-insuffisantes' && score > INSUFFICIENT_CONFIDENCE_CAP) {
    score = INSUFFICIENT_CONFIDENCE_CAP;
    reasons.push(`Plafond ${INSUFFICIENT_CONFIDENCE_CAP}/100 : données insuffisantes`);
  }
  const level: EstimateConfidenceLevel = score >= 70 ? 'eleve' : score >= 45 ? 'moyen' : 'faible';
  return { score, level, reasons };
}

const LEVEL_LABELS: Record<EstimateConfidenceLevel, string> = { faible: 'faible', moyen: 'moyenne', eleve: 'élevée' };

/** Estimation explicable depuis les observations canoniques d'UN vin × millésime. */
export function computeExplainableEstimate(observations: EstimateInput[], options: { now: Date }): ExplainableEstimate {
  const now = options.now.getTime();
  const computedAt = options.now.toISOString();
  let withoutPrice = 0;
  let tooOld = 0;
  let future = 0;
  const usable: Weighted[] = [];
  for (const observation of observations) {
    const value = observation.netComparableEur75cl;
    const time = new Date(observation.observedAt).getTime();
    if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0 || Number.isNaN(time)) {
      withoutPrice += 1;
      continue;
    }
    const ageDays = (now - time) / DAY;
    if (ageDays < -1) {
      future += 1;
      continue;
    }
    if (ageDays > ESTIMATE_LOOKBACK_DAYS) {
      tooOld += 1;
      continue;
    }
    const age = Math.max(0, ageDays);
    const formatWeight = !observation.format || observation.format === 'bouteille' ? 1 : NON_STANDARD_FORMAT_WEIGHT;
    usable.push({
      observation,
      value,
      ageDays: age,
      weight: Number((Math.pow(0.5, age / RECENCY_HALF_LIFE_DAYS) * formatWeight).toFixed(4)),
      day: new Date(time).toISOString().slice(0, 10),
    });
  }

  const sales = usable.filter((w) => w.observation.nature === 'vente-conclue');
  const retail = usable.filter((w) => w.observation.nature === 'prix-de-detail');
  const ignored = usable.length - sales.length - retail.length;
  const basis: ExplainableEstimateBasis =
    sales.length >= MIN_REALIZED_SALES ? 'ventes-conclues' : retail.length >= MIN_RETAIL_PRICES ? 'prix-de-detail' : 'donnees-insuffisantes';
  const used = basis === 'ventes-conclues' ? sales : basis === 'prix-de-detail' ? retail : [...sales, ...retail];

  const explanation: string[] = [];
  explanation.push(
    `${plural(observations.length, 'observation reçue', 'observations reçues')} pour ce vin × millésime ; ` +
      `${plural(usable.length, 'exploitable')} (prix net comparable connu, moins de 3 ans).`,
  );
  const excluded = [
    withoutPrice ? `${withoutPrice} sans prix comparable` : '',
    tooOld ? `${tooOld} de plus de 3 ans` : '',
    future ? `${future} datée(s) dans le futur` : '',
  ].filter(Boolean);
  if (excluded.length) explanation.push(`Écartées : ${excluded.join(', ')}.`);
  if (ignored > 0) {
    explanation.push(`${plural(ignored, 'offre ou annonce ignorée', 'offres ou annonces ignorées')} : un prix demandé n'est ni une vente ni un prix de détail.`);
  }
  if (basis === 'ventes-conclues') {
    explanation.push(`Base : ${plural(sales.length, 'vente conclue', 'ventes conclues')} (minimum ${MIN_REALIZED_SALES}) — une cote fondée sur des prix réellement payés.`);
  } else if (basis === 'prix-de-detail') {
    explanation.push(
      `Base : ${plural(sales.length, 'vente conclue', 'ventes conclues')} (minimum ${MIN_REALIZED_SALES}), donc pas de cote ; ` +
        `${plural(retail.length, 'prix de détail relevé', 'prix de détail relevés')} en magasin servent de repère. Un prix de détail n'est pas une valeur de revente.`,
    );
  } else {
    explanation.push(
      `Données insuffisantes : ${plural(sales.length, 'vente conclue', 'ventes conclues')} (minimum ${MIN_REALIZED_SALES}) ` +
        `et ${retail.length} prix de détail (minimum ${MIN_RETAIL_PRICES}) : aucun chiffre n'est publié.`,
    );
  }

  let low: number | null = null;
  let mid: number | null = null;
  let high: number | null = null;
  let dispersion: number | null = null;
  if (basis !== 'donnees-insuffisantes') {
    const entries = used.map((w) => ({ value: w.value, weight: w.weight }));
    low = weightedQuantile(entries, 0.25);
    mid = weightedQuantile(entries, 0.5);
    high = weightedQuantile(entries, 0.75);
    dispersion = mid > 0 ? Number(((high - low) / mid).toFixed(4)) : null;
    const values = used.map((w) => w.value);
    const byDate = [...used].sort((a, b) => a.day.localeCompare(b.day) || a.value - b.value);
    const oldest = byDate[0];
    const newest = byDate[byDate.length - 1];
    explanation.push(`Prix nets comparables (€ TTC / 75 cl, hors transport) : de ${formatEuro(Math.min(...values))} à ${formatEuro(Math.max(...values))}.`);
    explanation.push(
      `Pondération : poids = 0,5^(âge en jours / ${RECENCY_HALF_LIFE_DAYS}) × (1 en 75 cl, ${decimal(NON_STANDARD_FORMAT_WEIGHT, 1)} pour un autre format) ; ` +
        `plus récente le ${newest.day} (poids ${decimal(newest.weight, 3)}), plus ancienne le ${oldest.day} (poids ${decimal(oldest.weight, 3)}).`,
    );
    explanation.push(`Fourchette = quantiles pondérés P25 / médiane / P75 : ${formatEuro(low)} / ${formatEuro(mid)} / ${formatEuro(high)}.`);
    if (dispersion !== null) explanation.push(`Dispersion (P75 − P25) / médiane : ${decimal(dispersion * 100, 0)} %.`);
  }

  const unknownPremiums = used.filter((w) => w.observation.buyerPremium?.status === 'inconnus').length;
  if (unknownPremiums > 0) {
    explanation.push(`${plural(unknownPremiums, 'prix marteau')} sans taux de frais acheteur connu : pris tels quels (borne basse).`);
  }

  const days = used.map((w) => w.day).sort();
  const sources = new Set(used.map((w) => w.observation.sourceId)).size;
  const venues = distinctVenues(used);
  const confidence = explainableConfidence({
    basis,
    count: used.length,
    sources,
    venues,
    medianAgeDays: median(used.map((w) => w.ageDays)),
    dispersion,
    unknownPremiums,
  });
  explanation.push(`Confiance ${confidence.score}/100 (${LEVEL_LABELS[confidence.level]}).`);

  return {
    basis,
    low,
    mid,
    high,
    observationsCount: used.length,
    sourcesCount: sources,
    venuesCount: venues,
    dateRange: days.length ? { from: days[0], to: days[days.length - 1] } : null,
    updatedAt: days.length ? days[days.length - 1] : null,
    computedAt,
    confidence,
    explanation,
    methodVersion: EXPLAINABLE_METHOD_VERSION,
  };
}
