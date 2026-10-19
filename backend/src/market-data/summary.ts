import { computeComparableStats, MIN_COMPARABLES } from '../market/market-valuation.service';
import { BOTTLE_FORMATS, type BottleFormat, type ComparableSale } from '../market/market-source.interface';
import { MIN_BOTTLE_PRICE_EUR } from '../shared/eligibility';
import { REALIZED_KINDS } from './contract';
import { sha256Hex } from './dedup';
import { round2 } from './normalize';
import { sourceName } from './registry';
import type { SummaryObservation, SummaryRow, ValuationRow } from './store';

export const SUMMARY_METHOD_VERSION = 'v1';

/** Fenêtre des ventes conclues retenues pour la cote (36 mois). */
export const REALIZED_LOOKBACK_DAYS = 3 * 365;
/** Prix marchands récents (90 jours) ; annonces vues dans les 14 derniers jours ; bourse 30 jours. */
export const RETAIL_WINDOW_DAYS = 90;
/**
 * Fenêtre propre à certaines sources de prix marchands : les relevés
 * participatifs d'Open Prices sont épars (quelques relevés par produit et
 * par an), 12 mois restent représentatifs d'un prix en rayon.
 */
export const RETAIL_WINDOW_DAYS_BY_SOURCE: Readonly<Record<string, number>> = { 'open-prices': 365 };
export const LISTING_WINDOW_DAYS = 14;
export const EXCHANGE_WINDOW_DAYS = 30;
/** Ventes minimales dans chaque période de 12 mois pour publier une tendance. */
export const MIN_TREND_SALES = 2;
/** Volume de ventes sur 12 mois qui donne la composante « volume » maximale. */
export const LIQUIDITY_VOLUME_CAP = 24;

const DAY = 86_400_000;
const REALIZED = new Set<string>(REALIZED_KINDS);
const AUCTIONS = new Set(['enchere_marteau', 'enchere_frais_inclus']);

function ageDays(observedAt: string, now: number): number {
  return (now - new Date(observedAt).getTime()) / DAY;
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/**
 * Prix comparable d'une vente conclue, par bouteille de son format, en € :
 * un prix marteau dont la commission acheteur est connue est majoré de
 * celle-ci pour rester comparable aux prix « frais inclus ».
 */
export function realizedPriceEur(observation: SummaryObservation): number {
  if (observation.kind === 'enchere_marteau' && observation.buyerPremiumPct && observation.includesBuyerPremium !== true) {
    return round2(observation.priceEur * (1 + observation.buyerPremiumPct / 100));
  }
  return observation.priceEur;
}

function per75cl(observation: SummaryObservation): number {
  const factor = BOTTLE_FORMATS[observation.format as BottleFormat] ?? 1;
  return round2(realizedPriceEur(observation) / factor);
}

/**
 * Tendance 12 mois : médiane des ventes conclues (équivalent 75 cl) des 12
 * derniers mois vs les 12 mois précédents, en %. Null sans au moins
 * `MIN_TREND_SALES` ventes dans chaque période.
 */
export function trend12mPct(realized: SummaryObservation[], now: number): number | null {
  const recent = realized.filter((o) => ageDays(o.observedAt, now) <= 365).map(per75cl);
  const prior = realized.filter((o) => ageDays(o.observedAt, now) > 365 && ageDays(o.observedAt, now) <= 730).map(per75cl);
  if (recent.length < MIN_TREND_SALES || prior.length < MIN_TREND_SALES) return null;
  const recentMedian = median(recent)!;
  const priorMedian = median(prior)!;
  if (priorMedian <= 0) return null;
  return round2((recentMedian / priorMedian - 1) * 100);
}

/**
 * Score de liquidité 0-100 sur les 12 derniers mois :
 * `60 × min(1, ln(1 + n) / ln(1 + 24)) + 40 × (mois distincts avec au moins une vente / 12)`
 * où n = nombre de ventes conclues. 0 sans vente ; 100 = au moins 24 ventes
 * réparties sur les 12 mois.
 */
export function liquidityScore(realized: SummaryObservation[], now: number): number {
  const lastYear = realized.filter((o) => ageDays(o.observedAt, now) <= 365);
  if (lastYear.length === 0) return 0;
  const volume = Math.min(1, Math.log(1 + lastYear.length) / Math.log(1 + LIQUIDITY_VOLUME_CAP));
  const months = new Set(lastYear.map((o) => o.observedAt.slice(0, 7))).size;
  return Math.round(60 * volume + 40 * Math.min(1, months / 12));
}

/**
 * Bouteille visible sur le site : valeur de référence ≥ 50 €. Miroir de la
 * colonne générée SQL `wine_market_summary.is_eligible` (stockage en mémoire).
 */
export function summaryIsEligible(
  row: Pick<SummaryRow, 'estimate_mid' | 'retail_avg_eur' | 'listings_min_eur' | 'last_sale_eur'> | null | undefined,
): boolean {
  if (!row) return false;
  return (row.estimate_mid ?? row.retail_avg_eur ?? row.listings_min_eur ?? row.last_sale_eur ?? 0) >= MIN_BOTTLE_PRICE_EUR;
}

export interface ComputedSummary {
  summary: SummaryRow;
  valuation: ValuationRow;
}

/**
 * Synthèse de marché d'un millésime à partir de ses observations.
 * La fourchette (P25 / médiane pondérée / P75) n'utilise QUE les ventes
 * conclues (`REALIZED_KINDS`) ; prix marchands, annonces et cotations de
 * bourse sont publiés à part, comme contexte.
 */
export function computeSummary(wineVintageId: string, observations: SummaryObservation[], nowDate: Date = new Date()): ComputedSummary {
  const now = nowDate.getTime();
  const computedAt = nowDate.toISOString();
  const valid = observations.filter((o) => o.wineVintageId === wineVintageId && ageDays(o.observedAt, now) >= -1);
  const realizedAll = valid.filter((o) => REALIZED.has(o.kind)).sort((a, b) => b.observedAt.localeCompare(a.observedAt));
  const realized = realizedAll.filter((o) => ageDays(o.observedAt, now) <= REALIZED_LOOKBACK_DAYS);

  let estimateLow: number | null = null;
  let estimateMid: number | null = null;
  let estimateHigh: number | null = null;
  let dispersion: number | null = null;
  let medianAge: number | null = null;
  let insufficientReason: string | null = null;
  let comparables: Record<string, unknown>[] = [];

  if (realized.length >= MIN_COMPARABLES) {
    const sales: ComparableSale[] = realized.map((o) => ({
      source: o.sourceId,
      wine: wineVintageId,
      millesime: '',
      priceEur: realizedPriceEur(o),
      saleDate: o.observedAt.slice(0, 10),
      format: (o.format in BOTTLE_FORMATS ? o.format : 'bouteille') as BottleFormat,
      provenance: o.provenance ?? undefined,
      reference: o.externalRef ?? o.id,
    }));
    const stats = computeComparableStats(sales, now);
    estimateLow = stats.p25;
    estimateMid = stats.median;
    estimateHigh = stats.p75;
    dispersion = stats.dispersionRatio;
    medianAge = stats.medianAgeDays;
    comparables = stats.used.slice(0, 50).map((u, i) => ({
      observationId: realized[i].id,
      source: u.source,
      kind: realized[i].kind,
      priceEur: u.priceEur,
      priceEur75cl: u.normalizedPriceEur,
      date: u.saleDate,
      format: u.format,
      weight: u.weight,
      reference: u.reference ?? null,
    }));
  } else {
    insufficientReason =
      realized.length === 0
        ? `Aucune vente conclue sur ${REALIZED_LOOKBACK_DAYS / 365} ans (minimum ${MIN_COMPARABLES}) : prix marchands et annonces ne sont pas des ventes.`
        : `${realized.length} vente(s) conclue(s) sur ${REALIZED_LOOKBACK_DAYS / 365} ans, minimum ${MIN_COMPARABLES} pour publier une cote.`;
  }

  const lastSale = realizedAll[0];
  const retail = valid.filter(
    (o) => o.kind === 'prix_marchand' && ageDays(o.observedAt, now) <= (RETAIL_WINDOW_DAYS_BY_SOURCE[o.sourceId] ?? RETAIL_WINDOW_DAYS),
  );
  // Moyenne : prix individuels, ou à défaut moyennes publiées par l'agrégateur.
  const retailForAvg = retail.filter((o) => o.stat === null || o.stat === 'avg');
  const listings = valid.filter((o) => o.kind === 'annonce_marketplace' && ageDays(o.observedAt, now) <= LISTING_WINDOW_DAYS);
  const latestOf = (kind: string) =>
    valid
      .filter((o) => o.kind === kind && ageDays(o.observedAt, now) <= EXCHANGE_WINDOW_DAYS)
      .sort((a, b) => b.observedAt.localeCompare(a.observedAt))[0];
  const bid = latestOf('demande_bourse');
  const offer = latestOf('offre_bourse');
  const sources = [...new Set(realized.map((o) => o.sourceId))].sort();

  const summary: SummaryRow = {
    wine_vintage_id: wineVintageId,
    basis: estimateMid !== null ? 'ventes-comparables' : 'donnees-insuffisantes',
    estimate_low: estimateLow,
    estimate_mid: estimateMid,
    estimate_high: estimateHigh,
    comparables_count: realized.length,
    sources_count: sources.length,
    dispersion_ratio: dispersion,
    median_age_days: medianAge,
    insufficient_reason: insufficientReason,
    last_sale_eur: lastSale ? per75cl(lastSale) : null,
    last_sale_at: lastSale?.observedAt ?? null,
    last_sale_venue: lastSale ? (lastSale.venue ?? sourceName(lastSale.sourceId)) : null,
    auction_results_12m: valid.filter((o) => AUCTIONS.has(o.kind) && ageDays(o.observedAt, now) <= 365).length,
    retail_min_eur: retail.length ? Math.min(...retail.map((o) => o.priceEur75cl)) : null,
    retail_avg_eur: retailForAvg.length ? round2(retailForAvg.reduce((s, o) => s + o.priceEur75cl, 0) / retailForAvg.length) : null,
    retail_max_eur: retail.length ? Math.max(...retail.map((o) => o.priceEur75cl)) : null,
    retail_offers_count: retail.length,
    listings_count: listings.length,
    listings_min_eur: listings.length ? Math.min(...listings.map((o) => o.priceEur75cl)) : null,
    exchange_bid_eur: bid ? bid.priceEur75cl : null,
    exchange_offer_eur: offer ? offer.priceEur75cl : null,
    trend_12m_pct: trend12mPct(realized, now),
    // Sans aucune vente conclue connue, la liquidité est inconnue (null), pas nulle.
    liquidity_score: realizedAll.length ? liquidityScore(realized, now) : null,
    method_version: SUMMARY_METHOD_VERSION,
    computed_at: computedAt,
  };

  // Empreinte des preuves : une nouvelle ligne d'historique seulement si les
  // ventes retenues (ou la méthode) changent.
  const evidence = realized.map((o) => `${o.id}:${o.priceEur}:${o.observedAt.slice(0, 10)}`).sort();
  const valuation: ValuationRow = {
    wine_vintage_id: wineVintageId,
    as_of: computedAt,
    basis: summary.basis,
    estimate_low: estimateLow,
    estimate_mid: estimateMid,
    estimate_high: estimateHigh,
    comparables_count: realized.length,
    sources,
    comparables,
    evidence_hash: sha256Hex(`${SUMMARY_METHOD_VERSION}|${evidence.join('|')}`),
    method_version: SUMMARY_METHOD_VERSION,
  };
  return { summary, valuation };
}
