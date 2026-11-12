import {
  COTE_LOOKBACK_DAYS,
  computeCote,
  countDistinctSales,
  latestPerSheet,
  licenceExclusion,
  licenceNote,
  median,
  netPriceEur75cl,
  priceTaxBasisOf,
  saleKeyOf,
  type CoteLot,
} from '../market/cote';
import { MIN_BOTTLE_PRICE_EUR } from '../shared/eligibility';
import { REALIZED_KINDS } from './contract';
import { sha256Hex } from './dedup';
import { round2 } from './normalize';
import { sourceName } from './registry';
import type { SummaryObservation, SummaryRow, ValuationRow } from './store';

/** v2 (#194) : la cote compte des ventes distinctes, chaque vente pèse 1. */
export const SUMMARY_METHOD_VERSION = 'v2';

/** Fenêtre des ventes conclues retenues pour la cote (36 mois, celle du calcul unique `cote.ts`). */
export const REALIZED_LOOKBACK_DAYS = COTE_LOOKBACK_DAYS;
/** Prix marchands récents (90 jours) ; annonces vues dans les 14 derniers jours ; bourse 30 jours. */
export const RETAIL_WINDOW_DAYS = 90;
/**
 * Fenêtre propre à certaines sources de prix marchands : les relevés
 * participatifs d'Open Prices sont épars (quelques relevés par produit et
 * par an), 12 mois restent représentatifs d'un prix en rayon.
 */
export const RETAIL_WINDOW_DAYS_BY_SOURCE: Readonly<Record<string, number>> = { 'open-prices': 365 };

/** Fenêtre d'un prix de détail selon sa source (90 jours, sauf exception documentée) : même règle partout (#199). */
export function retailWindowDays(sourceId: string): number {
  return RETAIL_WINDOW_DAYS_BY_SOURCE[sourceId] ?? RETAIL_WINDOW_DAYS;
}
export const LISTING_WINDOW_DAYS = 14;
export const EXCHANGE_WINDOW_DAYS = 30;
/** Ventes distinctes minimales dans chaque période de 12 mois pour publier une tendance. */
export const MIN_TREND_SALES = 2;
/** Volume de ventes distinctes sur 12 mois qui donne la composante « volume » maximale. */
export const LIQUIDITY_VOLUME_CAP = 24;

const DAY = 86_400_000;
const REALIZED = new Set<string>(REALIZED_KINDS);
const AUCTIONS = new Set(['enchere_marteau', 'enchere_frais_inclus']);

function ageDays(observedAt: string, now: number): number {
  return (now - new Date(observedAt).getTime()) / DAY;
}

/**
 * Prix d'une vente conclue, par bouteille de son format, en € : un prix
 * marteau dont la commission acheteur est connue est majoré de celle-ci pour
 * rester comparable aux prix « frais inclus ».
 */
export function realizedPriceEur(observation: SummaryObservation): number {
  if (observation.kind === 'enchere_marteau' && observation.buyerPremiumPct && observation.includesBuyerPremium !== true) {
    return round2(observation.priceEur * (1 + observation.buyerPremiumPct / 100));
  }
  return observation.priceEur;
}

/** Prix net comparable (€ / 75 cl) d'une observation : même règle partout (`netPriceEur75cl`). */
export function netEur75cl(observation: SummaryObservation): number {
  return netPriceEur75cl({
    kind: observation.kind,
    priceEur75cl: observation.priceEur75cl,
    includesBuyerPremium: observation.includesBuyerPremium,
    buyerPremiumPct: observation.buyerPremiumPct,
  });
}

/** Observation relue → lot du calcul unique de la cote (maison, vente, pays et devise conservés). */
export function coteLotOf(observation: SummaryObservation): CoteLot {
  return {
    id: observation.id,
    sourceId: observation.sourceId,
    kind: observation.kind,
    priceEur75cl: netEur75cl(observation),
    observedAt: observation.observedAt,
    format: observation.format,
    venue: observation.venue,
    saleName: observation.saleName ?? null,
    country: observation.country ?? null,
    currency: observation.currency ?? null,
    reference: observation.externalRef,
    provenance: observation.provenance,
    priceTaxBasis: priceTaxBasisOf({ kind: observation.kind, includesVat: observation.includesVat, priceTaxBasis: observation.priceTaxBasis }),
  };
}

/** Médiane de chaque vente distincte (ses lots ne comptent qu'une fois). */
function saleMedians(observations: SummaryObservation[]): number[] {
  const bySale = new Map<string, number[]>();
  for (const observation of observations) {
    const key = saleKeyOf(coteLotOf(observation));
    bySale.set(key, [...(bySale.get(key) ?? []), netEur75cl(observation)]);
  }
  return [...bySale.values()].map((prices) => median(prices)!);
}

/**
 * Tendance 12 mois : médiane des ventes distinctes (médiane de leurs lots,
 * équivalent 75 cl) des 12 derniers mois vs les 12 mois précédents, en %.
 * Null sans au moins `MIN_TREND_SALES` ventes distinctes dans chaque période.
 */
export function trend12mPct(realized: SummaryObservation[], now: number): number | null {
  const recent = saleMedians(realized.filter((o) => ageDays(o.observedAt, now) <= 365));
  const prior = saleMedians(realized.filter((o) => ageDays(o.observedAt, now) > 365 && ageDays(o.observedAt, now) <= 730));
  if (recent.length < MIN_TREND_SALES || prior.length < MIN_TREND_SALES) return null;
  const recentMedian = median(recent)!;
  const priorMedian = median(prior)!;
  if (priorMedian <= 0) return null;
  return round2((recentMedian / priorMedian - 1) * 100);
}

/**
 * Score de liquidité 0-100 sur les 12 derniers mois :
 * `60 × min(1, ln(1 + n) / ln(1 + 24)) + 40 × (mois distincts avec au moins une vente / 12)`
 * où n = nombre de ventes distinctes (#194 : trois lots d'une même vacation
 * sont une vente). 0 sans vente ; 100 = au moins 24 ventes réparties sur les 12 mois.
 */
export function liquidityScore(realized: SummaryObservation[], now: number): number {
  const lastYear = realized.filter((o) => ageDays(o.observedAt, now) <= 365);
  if (lastYear.length === 0) return 0;
  const sales = countDistinctSales(lastYear.map(coteLotOf));
  const volume = Math.min(1, Math.log(1 + sales) / Math.log(1 + LIQUIDITY_VOLUME_CAP));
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
 * La fourchette (P25 / médiane pondérée / P75) vient du calcul unique de la
 * cote (`computeCote`, #194) : ventes conclues seulement, au moins 3 lots de
 * 3 ventes distinctes ; prix marchands, annonces et cotations de bourse sont
 * publiés à part, comme contexte. `comparables_count` compte des ventes distinctes.
 */
export function computeSummary(wineVintageId: string, observations: SummaryObservation[], nowDate: Date = new Date()): ComputedSummary {
  const now = nowDate.getTime();
  const computedAt = nowDate.toISOString();
  const valid = observations.filter((o) => o.wineVintageId === wineVintageId && ageDays(o.observedAt, now) >= -1);
  const realizedAll = valid.filter((o) => REALIZED.has(o.kind)).sort((a, b) => b.observedAt.localeCompare(a.observedAt));
  // Prix exclus de toute modélisation par leur licence (eBay, #69) : ni cote, ni tendance, ni liquidité.
  const modelled = realizedAll.filter((o) => !licenceExclusion(o));
  const realized = modelled.filter((o) => ageDays(o.observedAt, now) <= REALIZED_LOOKBACK_DAYS);
  const byId = new Map(realizedAll.map((o) => [o.id, o]));

  // Fenêtre de 36 mois et dates futures : appliquées par le calcul unique (au jour près).
  const cote = computeCote(realizedAll.map(coteLotOf), { asOf: nowDate });
  const quoted = cote.basis === 'ventes-conclues';
  const comparables: Record<string, unknown>[] = quoted
    ? cote.comparables.slice(0, 50).map((c) => ({
        observationId: c.id,
        source: c.sourceId,
        kind: c.kind,
        priceEur: byId.get(c.id) ? realizedPriceEur(byId.get(c.id)!) : null,
        priceEur75cl: c.priceEur75cl,
        date: c.day,
        format: c.format,
        weight: c.weight,
        reference: c.reference,
        house: c.house,
        saleKey: c.saleKey,
        lotsInSale: c.lotsInSale,
        country: c.country,
        currency: c.currency,
      }))
    : [];
  const insufficientReason = quoted
    ? null
    : cote.lotsCount === 0
      ? `Aucune vente conclue sur ${REALIZED_LOOKBACK_DAYS / 365} ans (minimum 3 ventes distinctes) : prix marchands et annonces ne sont pas des ventes.${licenceNote(cote.excluded.licence)}`
      : cote.insufficientReason;

  const lastSale = realizedAll[0];
  // Prix de détail récents, un par fiche (#199) : une fiche de monopole relevée deux fois, ou sous deux adresses, compte une fois.
  const retail = latestPerSheet(
    valid
      .filter((o) => o.kind === 'prix_marchand' && ageDays(o.observedAt, now) <= retailWindowDays(o.sourceId))
      .map((o) => ({ ...o, url: o.url ?? null })),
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
  const sources = [...new Set(cote.comparables.map((c) => c.sourceId))].sort();

  const summary: SummaryRow = {
    wine_vintage_id: wineVintageId,
    basis: quoted ? 'ventes-comparables' : 'donnees-insuffisantes',
    estimate_low: quoted ? cote.low : null,
    estimate_mid: quoted ? cote.mid : null,
    estimate_high: quoted ? cote.high : null,
    comparables_count: cote.salesCount,
    sources_count: sources.length,
    dispersion_ratio: quoted ? cote.dispersion : null,
    median_age_days: quoted ? cote.medianAgeDays : null,
    insufficient_reason: insufficientReason,
    last_sale_eur: lastSale ? netEur75cl(lastSale) : null,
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
    // Sans aucune vente conclue connue (hors eBay), la liquidité est inconnue (null), pas nulle.
    liquidity_score: modelled.length ? liquidityScore(realized, now) : null,
    method_version: SUMMARY_METHOD_VERSION,
    computed_at: computedAt,
  };

  // Empreinte des preuves : une nouvelle ligne d'historique seulement si les
  // ventes retenues (ou la méthode) changent.
  const evidence = cote.comparables.map((c) => `${c.id}:${c.priceEur75cl}:${c.day}:${c.saleKey}`).sort();
  const valuation: ValuationRow = {
    wine_vintage_id: wineVintageId,
    as_of: computedAt,
    basis: summary.basis,
    estimate_low: summary.estimate_low,
    estimate_mid: summary.estimate_mid,
    estimate_high: summary.estimate_high,
    comparables_count: cote.salesCount,
    sources,
    comparables,
    evidence_hash: sha256Hex(`${SUMMARY_METHOD_VERSION}|${evidence.join('|')}`),
    method_version: SUMMARY_METHOD_VERSION,
  };
  return { summary, valuation };
}
