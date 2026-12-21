import type { CanonicalObservation } from '../market-data/canonical';
import type { ExplainableEstimate, ExplainableEstimateBasis, RetailBenchmark } from '../market-data/contract';
import { retailWindowDays, RETAIL_WINDOW_DAYS, RETAIL_WINDOW_DAYS_BY_SOURCE } from '../market-data/summary';
import {
  computeCote,
  CONFIDENCE_LABELS,
  CONFIDENCE_LABELS_ES,
  COTE_MIN_DISTINCT_SALES,
  dayOf,
  decimal,
  formatEuro,
  INSUFFICIENT_CONFIDENCE_CAP,
  marketConfidence,
  median,
  NON_STANDARD_FORMAT_WEIGHT,
  plural,
  reasonList,
  RECENCY_HALF_LIFE_DAYS,
  RETAIL_CONFIDENCE_CAP,
  weightedQuantile,
  latestPerSheet,
  REFERENCE_TAX_COUNTRY,
  taxRegimeLabel,
  type CoteLot,
} from './cote';
import { lang, say } from '../common/lang';

/**
 * Estimation simple et explicable d'un vin × millésime (docs/pipeline-donnees.md,
 * « Estimation explicable »). Fonction pure : mêmes observations + même `now`
 * ⇒ même résultat, au caractère près.
 *
 * 1. Cote : calcul unique `computeCote` (#194), le même que la synthèse de
 *    marché et la valorisation des caves — au moins 3 lots de 3 ventes
 *    distinctes sur 36 mois → `ventes-conclues`.
 * 2. Sinon, ≥ 2 prix de détail de moins de 90 jours (même fenêtre que la
 *    synthèse, `retailWindowDays`), un par fiche de monopole → `prix-de-detail`
 *    (un repère, jamais une valeur de revente), chaque repère avec son pays et
 *    son régime fiscal, signalé « étranger » hors de France (#199) ; sinon
 *    `donnees-insuffisantes` (aucun chiffre). Offres et annonces : jamais.
 * 3. Poids : 0,5^(âge en jours / 365) × (1 en 75 cl, 0,7 pour un autre format),
 *    partagé entre les lots d'une même vente.
 * 4. Fourchette : quantiles pondérés P25 / médiane / P75.
 * 5. Confiance 0-100 : barème unique `marketConfidence` (cote.ts).
 */

export const EXPLAINABLE_METHOD_VERSION = 'explicable-v2';
/** Ventes distinctes minimales pour une cote (règle produit, identique à la synthèse). */
export const MIN_REALIZED_SALES = COTE_MIN_DISTINCT_SALES;
/** Prix de détail minimaux pour un repère « prix de détail ». */
export const MIN_RETAIL_PRICES = 2;
/** Prix de détail : 90 jours (exception documentée par source, `RETAIL_WINDOW_DAYS_BY_SOURCE`), comme la synthèse (#199). */
export const RETAIL_LOOKBACK_DAYS = RETAIL_WINDOW_DAYS;
const retailWindowText = () =>
  `${RETAIL_LOOKBACK_DAYS} ${say('jours', 'días')}${Object.entries(RETAIL_WINDOW_DAYS_BY_SOURCE)
    .map(([source, days]) => `, ${days} ${say('pour', 'para')} ${source}`)
    .join('')}`;
export { formatEuro, INSUFFICIENT_CONFIDENCE_CAP, NON_STANDARD_FORMAT_WEIGHT, RETAIL_CONFIDENCE_CAP };

const DAY = 86_400_000;

export type EstimateInput = Pick<
  CanonicalObservation,
  'sourceId' | 'nature' | 'netComparableEur75cl' | 'observedAt' | 'format' | 'venue' | 'buyerPremium'
> &
  Partial<
    Pick<CanonicalObservation, 'kind' | 'saleName' | 'country' | 'currency' | 'externalRef' | 'url' | 'taxCountry' | 'priceTaxBasis' | 'includesExcise'>
  > & {
    /** Identifiant de l'observation (stabilité de l'ordre, audit). */
    id?: string;
  };

interface Weighted {
  observation: EstimateInput;
  value: number;
  ageDays: number;
  weight: number;
  day: string;
}

function distinctVenues(list: Weighted[]): number {
  return new Set(list.map((w) => w.observation.venue?.trim().toLowerCase()).filter((v): v is string => Boolean(v))).size;
}

/** Barème de confiance unique (voir `marketConfidence`, cote.ts). */
export const explainableConfidence = marketConfidence;

/** Repère « prix de détail » exposé (#199) : lieu, pays, régime fiscal, signalé étranger hors de France. */
function benchmarkOf(w: Weighted): RetailBenchmark {
  const regime = {
    taxCountry: w.observation.taxCountry ?? w.observation.country ?? null,
    // Prix affiché au consommateur : TTC par défaut (directive 98/6/CE), sauf base déclarée.
    priceTaxBasis: w.observation.priceTaxBasis && w.observation.priceTaxBasis !== 'inconnu' ? w.observation.priceTaxBasis : ('ttc' as const),
    includesExcise: w.observation.includesExcise ?? null,
  };
  return {
    sourceId: w.observation.sourceId,
    venue: w.observation.venue,
    taxCountry: regime.taxCountry,
    priceTaxBasis: regime.priceTaxBasis,
    includesExcise: regime.includesExcise,
    foreign: regime.taxCountry !== REFERENCE_TAX_COUNTRY,
    regimeLabel: taxRegimeLabel(regime, lang()),
    priceEur75cl: w.value,
    observedAt: w.day,
    url: w.observation.url ?? null,
  };
}

/** Observation canonique de nature « vente conclue » → lot du calcul de la cote. */
function coteLot(observation: EstimateInput, index: number): CoteLot {
  return {
    id: observation.id ?? observation.externalRef ?? `observation-${index}`,
    sourceId: observation.sourceId,
    kind: observation.kind ?? null,
    priceEur75cl: observation.netComparableEur75cl,
    observedAt: observation.observedAt,
    format: observation.format,
    venue: observation.venue,
    saleName: observation.saleName ?? null,
    country: observation.country ?? null,
    currency: observation.currency ?? null,
    reference: observation.externalRef ?? null,
    buyerPremiumUnknown: observation.buyerPremium?.status === 'inconnus',
    priceTaxBasis: observation.priceTaxBasis ?? null,
  };
}

/** Estimation explicable depuis les observations canoniques d'UN vin × millésime. */
export function computeExplainableEstimate(observations: EstimateInput[], options: { now: Date }): ExplainableEstimate {
  const now = options.now.getTime();
  const computedAt = options.now.toISOString();

  // 1. Cote : calcul unique (ventes conclues seulement).
  const realized = observations.filter((o) => o.nature === 'vente-conclue');
  const cote = computeCote(realized.map(coteLot), { asOf: options.now, lang: lang() });
  const ignored = observations.filter((o) => o.nature === 'offre' || o.nature === 'annonce').length;
  const steps = reasonList(lang());
  const addIgnored = () => {
    if (!ignored) return;
    steps.add('fiche.ignorees', { offresEtAnnonces: ignored },
      `${plural(ignored, 'offre ou annonce ignorée', 'offres ou annonces ignorées')} : un prix demandé n'est ni une vente ni un prix de détail.`,
      `${plural(ignored, 'oferta o anuncio ignorado', 'ofertas o anuncios ignorados')}: un precio pedido no es ni una venta ni un precio minorista.`,
    );
  };

  if (cote.basis === 'ventes-conclues') {
    steps.add('fiche.observations', { recues: observations.length },
      `${plural(observations.length, 'observation reçue', 'observations reçues')} pour ce vin × millésime.`,
      `${plural(observations.length, 'observación recibida', 'observaciones recibidas')} para este vino × añada.`,
    );
    addIgnored();
    return {
      basis: 'ventes-conclues',
      low: cote.low,
      mid: cote.mid,
      high: cote.high,
      observationsCount: cote.lotsCount,
      salesCount: cote.salesCount,
      sourcesCount: cote.sourcesCount,
      venuesCount: cote.housesCount,
      dateRange: cote.dateRange,
      updatedAt: cote.dateRange?.to ?? null,
      computedAt,
      confidence: cote.confidence,
      decision: cote.decision,
      benchmarks: [],
      explanation: [...steps.texts, ...cote.explanation],
      explanationCodes: [...steps.codes, ...cote.explanationCodes],
      methodVersion: EXPLAINABLE_METHOD_VERSION,
    };
  }

  // 2. Pas de cote : repère « prix de détail » (jamais une valeur de revente), sinon rien.
  let withoutPrice = 0;
  let tooOld = 0;
  let future = 0;
  const candidates: Weighted[] = [];
  for (const observation of observations) {
    if (observation.nature !== 'prix-de-detail') continue;
    const value = observation.netComparableEur75cl;
    const day = dayOf(observation.observedAt);
    const time = day ? Date.parse(`${day}T00:00:00Z`) : Number.NaN;
    if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0 || Number.isNaN(time) || !day) {
      withoutPrice += 1;
      continue;
    }
    const ageDays = (now - time) / DAY;
    if (ageDays < -1) {
      future += 1;
      continue;
    }
    if (ageDays > retailWindowDays(observation.sourceId)) {
      tooOld += 1;
      continue;
    }
    const age = Math.max(0, ageDays);
    const formatWeight = !observation.format || observation.format === 'bouteille' ? 1 : NON_STANDARD_FORMAT_WEIGHT;
    candidates.push({ observation, value, ageDays: age, weight: Number((Math.pow(0.5, age / RECENCY_HALF_LIFE_DAYS) * formatWeight).toFixed(4)), day });
  }
  // Une fiche de monopole = lieu + numéro d'article (#199) : deux relevés ou deux adresses de la même fiche font un repère, le plus récent.
  const sheets = latestPerSheet(
    candidates.map((w, index) => ({
      id: w.observation.id ?? w.observation.externalRef ?? `prix-${index}`,
      sourceId: w.observation.sourceId,
      venue: w.observation.venue,
      url: w.observation.url ?? null,
      observedAt: w.day,
      weighted: w,
    })),
  );
  const sameSheet = candidates.length - sheets.length;
  const retail: Weighted[] = sheets.map((s) => s.weighted);
  retail.sort((a, b) => a.day.localeCompare(b.day) || a.value - b.value || (a.observation.id ?? '').localeCompare(b.observation.id ?? ''));
  const basis: ExplainableEstimateBasis = retail.length >= MIN_RETAIL_PRICES ? 'prix-de-detail' : 'donnees-insuffisantes';

  const windowText = retailWindowText();
  steps.add('detail.observations', { recues: observations.length, lots: cote.lotsCount, ventes: cote.salesCount, prixDeDetail: retail.length, fenetreJours: RETAIL_LOOKBACK_DAYS, fenetreJoursParSource: RETAIL_WINDOW_DAYS_BY_SOURCE },
    `${plural(observations.length, 'observation reçue', 'observations reçues')} pour ce vin × millésime ; ` +
      `${plural(cote.lotsCount, 'lot vendu retenu', 'lots vendus retenus')} de ${plural(cote.salesCount, 'vente distincte', 'ventes distinctes')}, ` +
      `${plural(retail.length, 'prix de détail exploitable', 'prix de détail exploitables')} (moins de ${windowText} ; un par fiche).`,
    `${plural(observations.length, 'observación recibida', 'observaciones recibidas')} para este vino × añada; ` +
      `${plural(cote.lotsCount, 'lote vendido seleccionado', 'lotes vendidos seleccionados')} de ${plural(cote.salesCount, 'venta distinta', 'ventas distintas')}, ` +
      `${plural(retail.length, 'precio minorista utilizable', 'precios minoristas utilizables')} (menos de ${windowText}; uno por ficha).`,
  );
  const excluded = [
    withoutPrice ? say(`${withoutPrice} sans prix comparable`, `${withoutPrice} sin precio comparable`) : '',
    tooOld ? say(`${tooOld} de plus de ${windowText}`, `${tooOld} de más de ${windowText}`) : '',
    future ? say(`${future} datée(s) dans le futur`, `${future} con fecha futura`) : '',
    sameSheet
      ? say(
          `${sameSheet} relevé(s) d'une fiche déjà retenue (même lieu, même numéro d'article)`,
          `${sameSheet} observación(es) de una ficha ya seleccionada (mismo lugar, mismo número de artículo)`,
        )
      : '',
  ].filter(Boolean);
  if (excluded.length) {
    steps.add('detail.ecartes', { sansPrix: withoutPrice, tropAnciens: tooOld, futurs: future, memeFiche: sameSheet, fenetreJours: RETAIL_LOOKBACK_DAYS, fenetreJoursParSource: RETAIL_WINDOW_DAYS_BY_SOURCE },
      `Prix de détail écartés : ${excluded.join(', ')}.`, `Precios minoristas descartados: ${excluded.join(', ')}.`);
  }
  addIgnored();
  const salesText = say(
    `${plural(cote.salesCount, 'vente distincte', 'ventes distinctes')} (${plural(cote.lotsCount, 'lot')}, minimum ${MIN_REALIZED_SALES} ventes distinctes)`,
    `${plural(cote.salesCount, 'venta distinta', 'ventas distintas')} (${plural(cote.lotsCount, 'lote', 'lotes')}, mínimo ${MIN_REALIZED_SALES} ventas distintas)`,
  );

  let low: number | null = null;
  let mid: number | null = null;
  let high: number | null = null;
  let dispersion: number | null = null;
  let benchmarks: RetailBenchmark[] = [];
  if (basis === 'prix-de-detail') {
    steps.add('detail.base', { ventes: cote.salesCount, lots: cote.lotsCount, minVentes: MIN_REALIZED_SALES, prixDeDetail: retail.length },
      `Base : ${salesText}, donc pas de cote ; ` +
        `${plural(retail.length, 'prix de détail relevé', 'prix de détail relevés')} en magasin servent de repère. Un prix de détail n'est pas une valeur de revente.`,
      `Base: ${salesText}, por tanto sin cotización; ` +
        `${plural(retail.length, 'precio minorista observado', 'precios minoristas observados')} en tienda sirven de referencia. Un precio minorista no es un valor de reventa.`,
    );
    const entries = retail.map((w) => ({ value: w.value, weight: w.weight }));
    low = weightedQuantile(entries, 0.25);
    mid = weightedQuantile(entries, 0.5);
    high = weightedQuantile(entries, 0.75);
    dispersion = mid > 0 ? Number(((high - low) / mid).toFixed(4)) : null;
    const values = retail.map((w) => w.value);
    const oldest = retail[0];
    const newest = retail[retail.length - 1];
    steps.add('detail.prix', { minEur: Math.min(...values), maxEur: Math.max(...values) },
      `Prix de détail (€ TTC / 75 cl) : de ${formatEuro(Math.min(...values))} à ${formatEuro(Math.max(...values))}.`,
      `Precio minorista (€ con IVA / 75 cl): de ${formatEuro(Math.min(...values))} a ${formatEuro(Math.max(...values))}.`,
    );
    steps.add('detail.ponderation', {
      demiVieJours: RECENCY_HALF_LIFE_DAYS, poidsAutreFormat: NON_STANDARD_FORMAT_WEIGHT,
      plusRecent: newest.day, poidsPlusRecent: newest.weight, plusAncien: oldest.day, poidsPlusAncien: oldest.weight,
    },
      `Pondération : poids = 0,5^(âge en jours / ${RECENCY_HALF_LIFE_DAYS}) × (1 en 75 cl, ${decimal(NON_STANDARD_FORMAT_WEIGHT, 1)} pour un autre format) ; ` +
        `plus récent le ${newest.day} (poids ${decimal(newest.weight, 3)}), plus ancien le ${oldest.day} (poids ${decimal(oldest.weight, 3)}).`,
      `Ponderación: peso = 0,5^(antigüedad en días / ${RECENCY_HALF_LIFE_DAYS}) × (1 en 75 cl, ${decimal(NON_STANDARD_FORMAT_WEIGHT, 1)} para otro formato); ` +
        `el más reciente el ${newest.day} (peso ${decimal(newest.weight, 3)}), el más antiguo el ${oldest.day} (peso ${decimal(oldest.weight, 3)}).`,
    );
    steps.add('cote.fourchette', { basEur: low, medianeEur: mid, hautEur: high },
      `Fourchette = quantiles pondérés P25 / médiane / P75 : ${formatEuro(low)} / ${formatEuro(mid)} / ${formatEuro(high)}.`,
      `Horquilla = cuantiles ponderados P25 / mediana / P75: ${formatEuro(low)} / ${formatEuro(mid)} / ${formatEuro(high)}.`,
    );
    if (dispersion !== null) {
      steps.add('cote.dispersion', { ratio: dispersion }, `Dispersion (P75 − P25) / médiane : ${decimal(dispersion * 100, 0)} %.`, `Dispersión (P75 − P25) / mediana: ${decimal(dispersion * 100, 0)} %.`);
    }
    // Plus récents d’abord, comme les autres listes de prix.
    benchmarks = [...retail].reverse().map((w) => benchmarkOf(w));
    const byPlace = new Map<string, number>();
    const placeParams = new Map<string, { lieu: string; pays: string | null; prix: number }>();
    for (const b of benchmarks) {
      const place = `${b.venue ?? b.sourceId} (${b.regimeLabel})`;
      byPlace.set(place, (byPlace.get(place) ?? 0) + 1);
      placeParams.set(place, { lieu: b.venue ?? b.sourceId, pays: b.taxCountry, prix: byPlace.get(place)! });
    }
    const places = [...byPlace].sort((a, b) => a[0].localeCompare(b[0], 'fr'));
    steps.add('detail.reperes', { lieux: places.map(([place]) => placeParams.get(place)!) },
      `Repères : ${places.map(([place, n]) => `${place} : ${n}`).join(' ; ')}.`,
      `Referencias: ${places.map(([place, n]) => `${place}: ${n}`).join('; ')}.`,
    );
    const foreign = [...new Set(benchmarks.filter((b) => b.foreign).map((b) => b.taxCountry ?? say('pays inconnu', 'país desconocido')))].sort();
    if (foreign.length) {
      steps.add('detail.etranger', { pays: [...new Set(benchmarks.filter((b) => b.foreign).map((b) => b.taxCountry))] },
        `Repère étranger (${foreign.join(', ')}) : prix de détail hors de France, avec la TVA, les accises et les marges de ce pays — ce n'est pas un prix français.`,
        `Referencia extranjera (${foreign.join(', ')}): precio minorista fuera de Francia, con el IVA, los impuestos especiales y los márgenes de ese país; no es un precio francés.`,
      );
    }
  } else {
    steps.add('detail.insuffisant', { ventes: cote.salesCount, lots: cote.lotsCount, minVentes: MIN_REALIZED_SALES, prixDeDetail: retail.length, minPrixDeDetail: MIN_RETAIL_PRICES },
      `Données insuffisantes : ${salesText} ` +
        `et ${retail.length} prix de détail (minimum ${MIN_RETAIL_PRICES}) : aucun chiffre n'est publié.`,
      `Datos insuficientes: ${salesText} ` +
        `y ${retail.length} precio(s) minorista(s) (mínimo ${MIN_RETAIL_PRICES}): no se publica ninguna cifra.`,
    );
  }

  const days = (basis === 'prix-de-detail' ? retail.map((w) => w.day) : [...retail.map((w) => w.day), ...cote.comparables.map((c) => c.day)]).sort();
  const confidence =
    basis === 'prix-de-detail'
      ? marketConfidence(
          {
            basis,
            count: retail.length,
            sources: new Set(retail.map((w) => w.observation.sourceId)).size,
            venues: distinctVenues(retail),
            medianAgeDays: median(retail.map((w) => w.ageDays)),
            dispersion,
            unknownPremiums: 0,
          },
          lang(),
        )
      : marketConfidence(
          {
            basis,
            count: cote.salesCount + retail.length,
            sources: new Set([...cote.comparables.map((c) => c.sourceId), ...retail.map((w) => w.observation.sourceId)]).size,
            venues: cote.housesCount + distinctVenues(retail),
            medianAgeDays: median([...cote.comparables.map((c) => c.ageDays), ...retail.map((w) => w.ageDays)]),
            dispersion: null,
            unknownPremiums: 0,
          },
          lang(),
        );
  steps.add('cote.confiance', { score: confidence.score, niveau: confidence.level },
    `Confiance ${confidence.score}/100 (${CONFIDENCE_LABELS[confidence.level]}).`,
    `Confianza ${confidence.score}/100 (${CONFIDENCE_LABELS_ES[confidence.level]}).`,
  );

  const usedSources = basis === 'prix-de-detail' ? new Set(retail.map((w) => w.observation.sourceId)).size : new Set([...cote.comparables.map((c) => c.sourceId), ...retail.map((w) => w.observation.sourceId)]).size;
  return {
    basis,
    low,
    mid,
    high,
    observationsCount: basis === 'prix-de-detail' ? retail.length : cote.lotsCount + retail.length,
    salesCount: cote.salesCount,
    sourcesCount: usedSources,
    venuesCount: basis === 'prix-de-detail' ? distinctVenues(retail) : cote.housesCount + distinctVenues(retail),
    dateRange: days.length ? { from: days[0], to: days[days.length - 1] } : null,
    updatedAt: days.length ? days[days.length - 1] : null,
    computedAt,
    confidence,
    // Un repère de détail n'est pas une cote : aucune cote n'est publiée.
    decision: 'abstention',
    benchmarks,
    explanation: steps.texts,
    explanationCodes: steps.codes,
    methodVersion: EXPLAINABLE_METHOD_VERSION,
  };
}
