import { NATURE_BY_KIND } from '../canonical';
import { defaultSleep } from '../http';
import type { ExplainableEstimateBasis, PipelineStepName, SyncRunSummary } from '../contract';
import { FrankfurterClient, FrankfurterConnector } from '../connectors/frankfurter.connector';
import { DEFAULT_QUERY_MIN_PRICE, OPEN_PRICES_CATEGORIES, OPEN_PRICES_PAGE_SIZE, OPEN_PRICES_SOURCE_ID, OpenPricesConnector, type OpenPricesItem } from '../connectors/open-prices.connector';
import { MarketIngestionService } from '../ingestion.service';
import { MarketSummaryService } from '../market-summary.service';
import { MarketSyncService } from '../market-sync.service';
import { MemoryMarketQueries } from '../memory-query.service';
import { MemoryMarketStore, type MemoryObservation, type MemoryWine } from '../memory-store';
import { defaultClock, type Clock } from '../pipeline-journal';
import { summaryIsEligible } from '../summary';
import type { FetchLike, FxRateRecord } from '../types';

/**
 * Démonstration reproductible du pipeline (`npm run demo:pipeline`) :
 * synchronisations réelles `frankfurter-bce` puis `open-prices` (deux fois :
 * la seconde prouve le dédoublonnage) sur le stockage en mémoire, avec le
 * référentiel de départ, à partir d'un instantané de réponses d'API publiques
 * (ou des API en direct). Aucun chiffre n'est saisi à la main : tout ce que
 * contient le rapport est calculé ici à partir des données.
 */

export const DEMO_METHOD_VERSION = 'demo-pipeline-v1';
export const OPEN_PRICES_ATTRIBUTION = 'Open Prices — Open Food Facts contributors';

export interface OpenPricesSnapshot {
  source: string;
  licence: string;
  api: string;
  documentation: string;
  capturedAt: string;
  query: { categories: string[]; params: Record<string, string>; maxPages: number; userAgent: string };
  requests: { category: string; page: number; url: string; total: number | null; pages: number | null; itemIds: number[] }[];
  itemCount: number;
  items: OpenPricesItem[];
}

export interface FxSnapshot {
  source: string;
  licence: string;
  documentation: string;
  capturedAt: string;
  latestUrl: string;
  latest: { base?: string; date?: string; rates?: Record<string, number> };
  seriesUrl: string | null;
  series: { base?: string; start_date?: string; end_date?: string; rates?: Record<string, Record<string, number>> } | null;
}

export interface PipelineDemoOptions {
  mode: 'instantane' | 'direct';
  /** Instantanés (mode `instantane`) : réponses rejouées, aucun appel réseau. */
  openPrices?: OpenPricesSnapshot;
  fx?: FxSnapshot;
  /** Date de référence (fenêtres de récence, pondération) : la date de capture en mode instantané. */
  now: Date;
  clock?: Clock;
  /** Mode direct : `fetch` réel. */
  fetch?: FetchLike;
}

/** Étape sans durée : la partie déterministe du journal. */
export interface DemoStep {
  name: PipelineStepName;
  inCount: number;
  outCount: number;
  rejected: Record<string, number>;
  details: Record<string, number>;
}

export interface DemoRun {
  label: string;
  sourceId: string;
  status: SyncRunSummary['status'];
  itemsFetched: number;
  itemsInserted: number;
  itemsUpdated: number;
  itemsRejected: number;
  rejectionReasons: Record<string, number>;
  error: string | null;
  steps: DemoStep[];
}

export interface DemoEstimateRow {
  wine: string;
  producer: string;
  vintage: string;
  region: string;
  basis: ExplainableEstimateBasis;
  low: number | null;
  mid: number | null;
  high: number | null;
  observationsCount: number;
  sourcesCount: number;
  venuesCount: number;
  from: string | null;
  to: string | null;
  confidenceScore: number;
  confidenceLevel: string;
  explanation: string[];
}

export interface MatchExample {
  label: string;
  wine: string;
  vintage: string;
  method: string;
}

export interface PipelineDemoReport {
  methodVersion: string;
  mode: 'instantane' | 'direct';
  referenceDate: string;
  input: {
    source: string;
    licence: string;
    attribution: string;
    api: string;
    documentation: string;
    capturedAt: string | null;
    categories: string[];
    params: Record<string, string>;
    maxPages: number;
    requests: number;
    itemsReceived: number;
    currencies: Record<string, number>;
    dateRange: { from: string; to: string } | null;
    fx: { latestDate: string | null; latestCurrencies: number; series: { from: string; to: string; currencies: string[]; days: number } | null };
    unrecordedRequests: string[];
  };
  referentiel: { winesBefore: number; winesAfter: number };
  runs: DemoRun[];
  matching: {
    observations: number;
    toReferentiel: number;
    createdFromBarcode: number;
    methods: Record<string, number>;
    winesCreated: number;
    /** Cuvées créées dont le producteur existait déjà au référentiel de départ. */
    createdWithKnownProducer: number;
    referentielExamples: MatchExample[];
    createdExamples: MatchExample[];
  };
  dedup: { sourceDuplicates: number; mergedInBatch: number; alreadyKnown: number; replay: { inserted: number; updated: number; unchanged: number; rejected: number } };
  coverage: {
    observations: number;
    wines: number;
    vintages: number;
    eligibleVintages: number;
    byRegion: Record<string, number>;
    byType: Record<string, number>;
  };
  estimates: DemoEstimateRow[];
  limits: {
    vintages: { observations: number; nonVintage: number };
    volume: { received: number; unknownVolume: number; formatFromVolume: number; formatDefault: number };
    appellation: { wines: number; unknown: number };
    spirits: number;
    outOfScope: number;
    belowThreshold: { rejected: number; received: number };
    discounted: number;
    proofTypes: Record<string, number>;
    concentration: {
      countries: Record<string, number>;
      topCities: { name: string; count: number }[];
      topStores: { name: string; count: number }[];
      distinctCities: number;
      distinctStores: number;
    };
    dispersion: { vintagesWithTwoOrMore: number; medianSpreadPct: number | null; max: { wine: string; vintage: string; spreadPct: number } | null };
    olderThanOneYear: number;
    /** Observations écrites par nature (vente conclue, prix de détail, offre, annonce). */
    natures: Record<string, number>;
  };
}

export interface DemoDurations {
  runs: { label: string; sourceId: string; steps: { name: PipelineStepName; durationMs: number }[]; totalMs: number }[];
  totalMs: number;
}

export interface PipelineDemoResult {
  report: PipelineDemoReport;
  durations: DemoDurations;
}

const JSON_HEADERS = { 'content-type': 'application/json' };

/** `fetch` qui rejoue les réponses enregistrées ; toute autre URL → 404 (et notée). */
export function replayFetch(openPrices: OpenPricesSnapshot, fx: FxSnapshot): { fetch: FetchLike; misses: string[] } {
  const byId = new Map(openPrices.items.map((item) => [item.id, item]));
  const responses = new Map<string, unknown>();
  const size = Number(openPrices.query.params.size ?? 100);
  for (const request of openPrices.requests) {
    responses.set(request.url, {
      items: request.itemIds.map((id) => byId.get(id)).filter(Boolean),
      total: request.total,
      page: request.page,
      pages: request.pages,
      size,
    });
  }
  responses.set(fx.latestUrl, fx.latest);
  const misses: string[] = [];
  const fetch: FetchLike = async (url) => {
    const body = responses.get(url);
    if (body === undefined) {
      if (!misses.includes(url)) misses.push(url);
      return new Response(JSON.stringify({ detail: "requête absente de l'instantané" }), { status: 404, headers: JSON_HEADERS });
    }
    return new Response(JSON.stringify(body), { status: 200, headers: JSON_HEADERS });
  };
  return { fetch, misses };
}

/** `fetch` réel qui conserve les prix Open Prices reçus (même rapport qu'en mode instantané). */
function recordingFetch(base: FetchLike, apiPrefix: string): { fetch: FetchLike; items: Map<number, OpenPricesItem>; requests: number } {
  const state = { fetch: base, items: new Map<number, OpenPricesItem>(), requests: 0 };
  state.fetch = async (url, init) => {
    const response = await base(url, init);
    if (url.startsWith(apiPrefix) && response.ok) {
      state.requests += 1;
      const payload = (await response.clone().json()) as { items?: OpenPricesItem[] };
      for (const item of payload.items ?? []) if (typeof item?.id === 'number' && !state.items.has(item.id)) state.items.set(item.id, item);
    }
    return response;
  };
  return state;
}

/** Série Frankfurter (base EUR) → taux à précharger dans `fx_rates`. */
export function fxSeriesRecords(series: FxSnapshot['series']): FxRateRecord[] {
  const out: FxRateRecord[] = [];
  for (const [date, rates] of Object.entries(series?.rates ?? {}).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
    for (const [currency, rate] of Object.entries(rates).sort(([a], [b]) => (a < b ? -1 : 1))) {
      if (/^[A-Z]{3}$/.test(currency) && rate > 0) out.push({ currency, date, ratePerEur: rate, source: 'BCE via Frankfurter (instantané)' });
    }
  }
  return out;
}

function increment(map: Record<string, number>, key: string, count = 1): void {
  map[key] = (map[key] ?? 0) + count;
}

function sortedRecord(map: Record<string, number>): Record<string, number> {
  return Object.fromEntries(Object.entries(map).sort(([a, x], [b, y]) => y - x || (a < b ? -1 : a > b ? 1 : 0)));
}

function top(map: Record<string, number>, limit: number): { name: string; count: number }[] {
  return Object.entries(sortedRecord(map))
    .slice(0, limit)
    .map(([name, count]) => ({ name, count }));
}

function byText(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function median(values: number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function demoRun(label: string, summary: SyncRunSummary): DemoRun {
  return {
    label,
    sourceId: summary.sourceId,
    status: summary.status,
    itemsFetched: summary.itemsFetched,
    itemsInserted: summary.itemsInserted,
    itemsUpdated: summary.itemsUpdated,
    itemsRejected: summary.itemsRejected,
    rejectionReasons: sortedRecord(summary.rejectionReasons),
    error: summary.error,
    steps: summary.steps.map((step) => ({
      name: step.name,
      inCount: step.inCount,
      outCount: step.outCount,
      rejected: sortedRecord(step.rejected),
      details: sortedRecord(step.details ?? {}),
    })),
  };
}

function stepOf(run: DemoRun | undefined, name: PipelineStepName): DemoStep | undefined {
  return run?.steps.find((step) => step.name === name);
}

function rejectedAnywhere(run: DemoRun | undefined, reason: string): number {
  return (run?.steps ?? []).reduce((sum, step) => sum + (step.rejected[reason] ?? 0), 0);
}

export async function runPipelineDemo(options: PipelineDemoOptions): Promise<PipelineDemoResult> {
  const clock = options.clock ?? defaultClock;
  const now = options.now;
  const store = MemoryMarketStore.withReferentiel();
  const winesBefore = store.wines.length;
  const producersBefore = new Set(store.producers.map((p) => p.id));

  let fetchImpl: FetchLike;
  let misses: string[] = [];
  let recorder: ReturnType<typeof recordingFetch> | null = null;
  if (options.mode === 'instantane') {
    if (!options.openPrices || !options.fx) throw new Error('Mode instantané : instantanés Open Prices et BCE requis');
    const replay = replayFetch(options.openPrices, options.fx);
    fetchImpl = replay.fetch;
    misses = replay.misses;
    // Série BCE déjà connue (équivalent des synchronisations quotidiennes passées).
    await store.upsertFxRates(fxSeriesRecords(options.fx.series));
  } else {
    recorder = recordingFetch(options.fetch ?? ((input, init) => fetch(input, init)), 'https://prices.openfoodfacts.org/');
    fetchImpl = recorder.fetch;
  }
  // Instantané : aucune attente (réponses locales) ; direct : 1 requête / s (RateLimiter du connecteur).
  const sleep = options.mode === 'instantane' ? async () => {} : defaultSleep;

  const ingestion = new MarketIngestionService(store, new FrankfurterClient({ fetch: fetchImpl, sleep }), clock);
  const sync = new MarketSyncService(store, [new FrankfurterConnector(), new OpenPricesConnector()], ingestion, new MarketSummaryService(store), {
    fetch: fetchImpl,
    sleep,
    now: () => now,
    databaseConfigured: () => true,
    clock,
  });

  const [fxRun] = await sync.run('frankfurter-bce', 'admin');
  const [pricesRun] = await sync.run(OPEN_PRICES_SOURCE_ID, 'admin');
  const firstPassRequests = recorder?.requests ?? 0;
  // Rejeu immédiat du même passage : le dédoublonnage doit tout reconnaître.
  const [replayRun] = await sync.run(OPEN_PRICES_SOURCE_ID, 'admin');

  const runs = [demoRun('Taux BCE (frankfurter-bce)', fxRun), demoRun('Open Prices — premier passage', pricesRun), demoRun('Open Prices — rejeu', replayRun)];
  const prices = runs[1];

  // ── Données reçues ─────────────────────────────────────────────────────
  const items = options.mode === 'instantane' ? options.openPrices!.items : [...recorder!.items.values()];
  const itemById = new Map(items.map((item) => [String(item.id), item]));
  const currencies: Record<string, number> = {};
  for (const item of items) increment(currencies, String(item.currency ?? 'inconnue'));
  const itemDays = items.map((item) => item.date).filter((d): d is string => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)).sort();
  const seriesDays = Object.keys(options.fx?.series?.rates ?? {}).sort();
  const seriesCurrencies = [...new Set(Object.values(options.fx?.series?.rates ?? {}).flatMap((r) => Object.keys(r)))].sort();
  // Mode direct : derniers taux tels qu'enregistrés par le passage frankfurter-bce.
  const bceDates = store.fx.filter((r) => r.source === 'BCE via Frankfurter').map((r) => r.date).sort();
  const latestBce = bceDates[bceDates.length - 1];
  const latestFx =
    options.mode === 'instantane'
      ? options.fx!.latest
      : { date: latestBce, rates: Object.fromEntries(store.fx.filter((r) => r.date === latestBce).map((r) => [r.currency, r.ratePerEur])) };

  // ── Observations écrites (premier passage) et vins ─────────────────────
  const observations = store.observations.filter((o) => o.source_id === OPEN_PRICES_SOURCE_ID && !o.excluded);
  const wineByVintage = new Map<string, { wine: MemoryWine; vintage: string }>();
  for (const wine of store.wines) for (const v of wine.vintages) wineByVintage.set(v.id, { wine, vintage: v.vintage });
  const createdFromBarcode = (wine: MemoryWine) => wine.metadata?.source === OPEN_PRICES_SOURCE_ID;
  const methods: Record<string, number> = {};
  const referentielExamples: MatchExample[] = [];
  const createdExamples: MatchExample[] = [];
  let toReferentiel = 0;
  let created = 0;
  const example = (o: MemoryObservation, hit: { wine: MemoryWine; vintage: string }): MatchExample => {
    const item = itemById.get(String(o.external_ref ?? ''));
    const label = [item?.product?.brands, item?.product?.product_name ?? item?.product_name].filter(Boolean).join(' — ') || o.raw_name;
    return { label: String(label).slice(0, 120), wine: hit.wine.name, vintage: hit.vintage, method: String(o.raw.match ?? '') };
  };
  for (const o of observations) {
    const hit = wineByVintage.get(o.wine_vintage_id);
    if (!hit) continue;
    increment(methods, String(o.raw.match ?? 'inconnue'));
    if (createdFromBarcode(hit.wine)) {
      created += 1;
      createdExamples.push(example(o, hit));
    } else {
      toReferentiel += 1;
      referentielExamples.push(example(o, hit));
    }
  }
  const pickExamples = (list: MatchExample[]) => {
    const seen = new Set<string>();
    return [...list]
      .sort((a, b) => byText(a.wine, b.wine) || byText(a.vintage, b.vintage) || byText(a.label, b.label))
      .filter((e) => (seen.has(e.wine) ? false : (seen.add(e.wine), true)))
      .slice(0, 6);
  };

  // ── Couverture ─────────────────────────────────────────────────────────
  const vintageIds = [...new Set(observations.map((o) => o.wine_vintage_id))];
  const wineIds = new Set(vintageIds.map((id) => wineByVintage.get(id)?.wine.wineId).filter(Boolean));
  const byRegion: Record<string, number> = {};
  const byType: Record<string, number> = {};
  for (const wine of store.wines.filter((w) => wineIds.has(w.wineId))) {
    increment(byRegion, wine.region ?? 'Autre');
    increment(byType, wine.wineType ?? 'inconnu');
  }
  const eligibleVintages = vintageIds.filter((id) => summaryIsEligible(store.summaries.get(id))).length;

  // ── Estimations explicables (≥ 2 observations) ─────────────────────────
  const queries = new MemoryMarketQueries(store, () => now);
  const perVintage = new Map<string, MemoryObservation[]>();
  for (const o of observations) perVintage.set(o.wine_vintage_id, [...(perVintage.get(o.wine_vintage_id) ?? []), o]);
  const estimates: DemoEstimateRow[] = [];
  for (const [id, list] of perVintage) {
    if (list.length < 2) continue;
    const detail = await queries.wineDetail(id);
    const e = detail.explainableEstimate;
    estimates.push({
      wine: detail.wine.wineName,
      producer: detail.wine.producerName,
      vintage: detail.wine.vintage,
      region: detail.wine.region,
      basis: e.basis,
      low: e.low,
      mid: e.mid,
      high: e.high,
      observationsCount: e.observationsCount,
      sourcesCount: e.sourcesCount,
      venuesCount: e.venuesCount,
      from: e.dateRange?.from ?? null,
      to: e.dateRange?.to ?? null,
      confidenceScore: e.confidence.score,
      confidenceLevel: e.confidence.level,
      explanation: e.explanation,
    });
  }
  estimates.sort((a, b) => byText(a.wine, b.wine) || byText(a.vintage, b.vintage));

  // ── Limites observées ──────────────────────────────────────────────────
  const countries: Record<string, number> = {};
  const cities: Record<string, number> = {};
  const stores: Record<string, number> = {};
  const proofTypes: Record<string, number> = {};
  let discounted = 0;
  for (const o of observations) {
    const item = itemById.get(String(o.external_ref ?? ''));
    const location = item?.location as (OpenPricesItem['location'] & { osm_address_city?: string | null }) | null | undefined;
    increment(countries, o.country ?? 'inconnu');
    increment(cities, location?.osm_address_city?.trim() || 'ville non renseignée');
    increment(stores, location?.osm_brand?.trim() || location?.osm_name?.trim() || 'magasin non renseigné');
    increment(proofTypes, item?.proof?.type ?? 'inconnu');
    if (o.raw.discounted === true) discounted += 1;
  }
  const spreads: { wine: string; vintage: string; spreadPct: number }[] = [];
  for (const [id, list] of perVintage) {
    if (list.length < 2) continue;
    const values = list.map((o) => o.price_eur_75cl);
    const mid = median(values)!;
    const hit = wineByVintage.get(id)!;
    spreads.push({ wine: hit.wine.name, vintage: hit.vintage, spreadPct: Math.round(((Math.max(...values) - Math.min(...values)) / mid) * 1000) / 10 });
  }
  spreads.sort((a, b) => b.spreadPct - a.spreadPct || byText(a.wine, b.wine));
  const nowMs = now.getTime();
  const olderThanOneYear = observations.filter((o) => nowMs - Date.parse(o.observed_at) > 365 * 86_400_000).length;
  const normalisation = stepOf(prices, 'normalisation');

  const report: PipelineDemoReport = {
    methodVersion: DEMO_METHOD_VERSION,
    mode: options.mode,
    referenceDate: now.toISOString(),
    input: {
      source: options.openPrices?.source ?? OPEN_PRICES_ATTRIBUTION,
      licence: options.openPrices?.licence ?? 'ODbL 1.0 (Open Database License)',
      attribution: OPEN_PRICES_ATTRIBUTION,
      api: options.openPrices?.api ?? 'https://prices.openfoodfacts.org/api/v1/prices',
      documentation: options.openPrices?.documentation ?? 'https://prices.openfoodfacts.org/api/docs',
      capturedAt: options.openPrices?.capturedAt ?? null,
      // Mode direct : paramètres par défaut du connecteur (variables OPEN_PRICES_* neutralisées par le script).
      categories: options.openPrices?.query.categories ?? [...OPEN_PRICES_CATEGORIES],
      params: options.openPrices?.query.params ?? { price__gte: String(DEFAULT_QUERY_MIN_PRICE), order_by: '-date', size: String(OPEN_PRICES_PAGE_SIZE) },
      maxPages: options.openPrices?.query.maxPages ?? 10,
      requests: options.mode === 'instantane' ? options.openPrices!.requests.length : firstPassRequests,
      itemsReceived: items.length,
      currencies: sortedRecord(currencies),
      dateRange: itemDays.length ? { from: itemDays[0], to: itemDays[itemDays.length - 1] } : null,
      fx: {
        latestDate: latestFx?.date ?? null,
        latestCurrencies: Object.keys(latestFx?.rates ?? {}).length,
        series: seriesDays.length ? { from: seriesDays[0], to: seriesDays[seriesDays.length - 1], currencies: seriesCurrencies, days: seriesDays.length } : null,
      },
      unrecordedRequests: [...misses],
    },
    referentiel: { winesBefore, winesAfter: store.wines.length },
    runs,
    matching: {
      observations: observations.length,
      toReferentiel,
      createdFromBarcode: created,
      methods: sortedRecord(methods),
      winesCreated: stepOf(prices, 'rapprochement')?.details.vins_crees ?? 0,
      createdWithKnownProducer: store.wines.filter((w) => createdFromBarcode(w) && producersBefore.has(w.producerId)).length,
      referentielExamples: pickExamples(referentielExamples),
      createdExamples: pickExamples(createdExamples),
    },
    dedup: {
      sourceDuplicates: rejectedAnywhere(prices, 'doublon_source'),
      mergedInBatch: stepOf(prices, 'dedoublonnage')?.details.fusionnees_dans_le_lot ?? 0,
      alreadyKnown: stepOf(prices, 'dedoublonnage')?.details.deja_connues ?? 0,
      replay: {
        inserted: runs[2].itemsInserted,
        updated: runs[2].itemsUpdated,
        unchanged: stepOf(runs[2], 'stockage')?.details.inchangees ?? 0,
        rejected: runs[2].itemsRejected,
      },
    },
    coverage: {
      observations: observations.length,
      wines: wineIds.size,
      vintages: vintageIds.length,
      eligibleVintages,
      byRegion: sortedRecord(byRegion),
      byType: sortedRecord(byType),
    },
    estimates,
    limits: {
      vintages: {
        observations: observations.length,
        nonVintage: observations.filter((o) => wineByVintage.get(o.wine_vintage_id)?.vintage === 'NV').length,
      },
      volume: {
        received: items.length,
        unknownVolume: rejectedAnywhere(prices, 'contenance_inconnue'),
        formatFromVolume: normalisation?.details['format_deduit-du-volume'] ?? 0,
        formatDefault: normalisation?.details['format_par-defaut'] ?? 0,
      },
      appellation: {
        wines: wineIds.size,
        unknown: store.wines.filter((w) => wineIds.has(w.wineId) && !w.appellationId).length,
      },
      spirits: rejectedAnywhere(prices, 'spiritueux'),
      outOfScope: rejectedAnywhere(prices, 'hors_perimetre'),
      belowThreshold: { rejected: rejectedAnywhere(prices, 'prix_inferieur_seuil'), received: items.length },
      discounted,
      proofTypes: sortedRecord(proofTypes),
      concentration: {
        countries: sortedRecord(countries),
        topCities: top(cities, 5),
        topStores: top(stores, 5),
        distinctCities: Object.keys(cities).length,
        distinctStores: Object.keys(stores).length,
      },
      dispersion: {
        vintagesWithTwoOrMore: spreads.length,
        medianSpreadPct: median(spreads.map((s) => s.spreadPct)),
        max: spreads[0] ?? null,
      },
      olderThanOneYear,
      natures: sortedRecord(observations.reduce<Record<string, number>>((acc, o) => (increment(acc, NATURE_BY_KIND[o.kind]), acc), {})),
    },
  };

  const durations: DemoDurations = {
    runs: [
      { label: runs[0].label, summary: fxRun },
      { label: runs[1].label, summary: pricesRun },
      { label: runs[2].label, summary: replayRun },
    ].map(({ label, summary }) => {
      const steps = summary.steps.map((step) => ({ name: step.name, durationMs: step.durationMs }));
      return { label, sourceId: summary.sourceId, steps, totalMs: Math.round(steps.reduce((sum, s) => sum + s.durationMs, 0) * 10) / 10 };
    }),
    totalMs: 0,
  };
  durations.totalMs = Math.round(durations.runs.reduce((sum, r) => sum + r.totalMs, 0) * 10) / 10;
  return { report, durations };
}
