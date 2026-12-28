import { Logger } from '@nestjs/common';
import { apiError } from '../common/api-errors';
import type { SupabaseClient } from '@supabase/supabase-js';
import { assertDb, databaseConfigured, supabaseAdmin } from '../database/supabase-admin';
import { taxRegimeOf } from '../market/cote';
import { computeExplainableEstimate } from '../market/explainable-estimate';
import { canonicalFromMarketObservation } from './canonical';
import {
  MIN_INDEX_CONSTITUENTS,
  REALIZED_KINDS,
  type AuctionResult,
  type AuctionsPage,
  type ExplainableEstimate,
  type ListAuctionsParams,
  type ListMarketWinesParams,
  type MarketIndexSeries,
  type MarketIndexUnavailable,
  type MarketStorage,
  type MarketObservation,
  type MarketOverview,
  type MarketSourceStatus,
  type MarketWine,
  type MarketWineDetail,
  type ObservationKind,
  type Paginated,
  type SyncRunSummary,
  type SyncStatus,
  type ValuationBasis,
  type ValuationPoint,
  type WineTypeCode,
} from './contract';
import { normalizeWineName } from './normalize';
import { REGION_INFO, REGIONS, regionLabel, regionsOfCountry, type Region, type RegionCountry } from '../shared/regions';
import { parsePipelineSteps } from './pipeline-journal';
import { orderByRelevance, rankSearchHits } from './search-relevance';
import { isEnvConfigured, SOURCE_REGISTRY, sourceDefinition, sourceName, staticSourceStatus } from './registry';

type Row = Record<string, unknown>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const OFFER_KINDS = new Set<ObservationKind>(['prix_marchand', 'offre_bourse', 'demande_bourse']);
const REALIZED = new Set<ObservationKind>(REALIZED_KINDS);

/** Libellés des indices calculés par `refresh_market_indices()`. */
export const INDEX_LABELS: Record<string, string> = {
  'PB-ALL': 'Indice Prestige Bottles — tout le périmètre',
  'PB-ES': 'Espagne',
  ...Object.fromEntries(REGIONS.map((region) => [`PB-${region.toUpperCase()}`, regionLabel(region)])),
};

export const WINE_SORT_COLUMNS: Record<NonNullable<ListMarketWinesParams['sortBy']>, string> = {
  estimateMid: 'estimate_mid',
  trend12mPct: 'trend_12m_pct',
  lastSaleAt: 'last_sale_at',
  wineName: 'wine_name',
  vintage: 'vintage',
  liquidityScore: 'liquidity_score',
};

function num(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function str(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

function page<T>(items: T[], total: number, pageNumber: number, pageSize: number): Paginated<T> {
  return { items, total, page: pageNumber, pageSize, totalPages: Math.max(1, Math.ceil(total / pageSize)) };
}

/** Ligne de la vue `market_wines` → contrat. */
export function mapMarketWine(row: Row): MarketWine {
  return {
    wineVintageId: String(row.wine_vintage_id),
    wineId: String(row.wine_id),
    wineSlug: String(row.wine_slug),
    wineName: String(row.wine_name),
    vintage: String(row.vintage),
    wineType: row.wine_type as WineTypeCode,
    region: String(row.region),
    country: String(row.country ?? 'FR'),
    classification: str(row.classification),
    producerName: String(row.producer_name ?? ''),
    appellationName: str(row.appellation_name),
    lwin7: str(row.lwin7),
    lwin11: str(row.lwin11),
    drinkFrom: num(row.drink_from),
    drinkTo: num(row.drink_to),
    criticScore: num(row.critic_score),
    basis: (row.basis as ValuationBasis | null) ?? 'donnees-insuffisantes',
    estimateLow: num(row.estimate_low),
    estimateMid: num(row.estimate_mid),
    estimateHigh: num(row.estimate_high),
    comparablesCount: num(row.comparables_count) ?? 0,
    sourcesCount: num(row.sources_count) ?? 0,
    lastSaleEur: num(row.last_sale_eur),
    lastSaleAt: str(row.last_sale_at),
    lastSaleVenue: str(row.last_sale_venue),
    auctionResults12m: num(row.auction_results_12m) ?? 0,
    retailMinEur: num(row.retail_min_eur),
    retailAvgEur: num(row.retail_avg_eur),
    retailMaxEur: num(row.retail_max_eur),
    listingsCount: num(row.listings_count) ?? 0,
    listingsMinEur: num(row.listings_min_eur),
    trend12mPct: num(row.trend_12m_pct),
    liquidityScore: num(row.liquidity_score),
    isEligible: row.is_eligible === true,
    computedAt: str(row.computed_at),
  };
}

export function mapAuction(row: Row): AuctionResult {
  return {
    id: String(row.id),
    observedAt: String(row.observed_at),
    sourceId: String(row.source_id),
    venue: str(row.venue),
    saleName: str(row.sale_name),
    lotNumber: str(row.lot_number),
    kind: row.kind as ObservationKind,
    price: num(row.price) ?? 0,
    currency: String(row.currency ?? 'EUR').trim(),
    priceEur: num(row.price_eur) ?? 0,
    priceEur75cl: num(row.price_eur_75cl) ?? 0,
    includesBuyerPremium: typeof row.includes_buyer_premium === 'boolean' ? row.includes_buyer_premium : null,
    format: String(row.format ?? 'bouteille'),
    lotQuantity: num(row.lot_quantity) ?? 1,
    url: str(row.url),
    wineVintageId: String(row.wine_vintage_id),
    wineName: String(row.wine_name),
    vintage: String(row.vintage),
    region: String(row.region),
    wineType: row.wine_type as WineTypeCode,
  };
}

/** Observation avec vin imbriqué (PostgREST) → colonnes à plat de la vue `auction_results`. */
export function flattenObservationRow(row: Row): Row {
  const vintage = (Array.isArray(row.wine_vintages) ? row.wine_vintages[0] : row.wine_vintages) as Row | undefined;
  const wine = (Array.isArray(vintage?.wines) ? vintage?.wines[0] : vintage?.wines) as Row | undefined;
  return { ...row, wine_name: wine?.name ?? '', vintage: vintage?.vintage ?? '', region: wine?.region ?? 'Autre', wine_type: wine?.wine_type ?? 'vin_rouge' };
}

export function mapObservation(row: Row): MarketObservation {
  const source = (Array.isArray(row.market_sources) ? row.market_sources[0] : row.market_sources) as Row | null | undefined;
  return {
    id: String(row.id),
    sourceId: String(row.source_id),
    sourceName: str(source?.name) ?? sourceName(String(row.source_id)),
    kind: row.kind as ObservationKind,
    rawName: String(row.raw_name ?? ''),
    price: num(row.price) ?? 0,
    currency: String(row.currency ?? 'EUR').trim(),
    priceEur: num(row.price_eur) ?? 0,
    priceEur75cl: num(row.price_eur_75cl) ?? 0,
    includesBuyerPremium: typeof row.includes_buyer_premium === 'boolean' ? row.includes_buyer_premium : null,
    buyerPremiumPct: num(row.buyer_premium_pct),
    format: String(row.format ?? 'bouteille'),
    lotQuantity: num(row.lot_quantity) ?? 1,
    observedAt: String(row.observed_at),
    country: str(row.country)?.trim() ?? null,
    venue: str(row.venue),
    saleName: str(row.sale_name),
    lotNumber: str(row.lot_number),
    url: str(row.url),
    provenance: str(row.provenance),
    // Base fiscale (#199) : colonnes de la migration 20261123000100, sinon déduite (lignes antérieures).
    ...taxRegimeOf({
      kind: String(row.kind),
      includesVat: typeof row.includes_vat === 'boolean' ? row.includes_vat : null,
      priceTaxBasis: str(row.price_tax_basis),
      country: str(row.tax_country) ?? (str(row.price_tax_basis) ? null : str(row.country)),
    }),
    ...(typeof row.includes_excise === 'boolean' ? { includesExcise: row.includes_excise } : {}),
  };
}

/**
 * Estimation explicable d'un millésime depuis ses observations relues
 * (toutes natures : la fonction ne retient que ventes conclues et prix de détail).
 */
export function explainableEstimateOf(observations: MarketObservation[], vintage: string | null, now: Date = new Date()): ExplainableEstimate {
  return computeExplainableEstimate(
    observations.map((observation) => ({ ...canonicalFromMarketObservation(observation, vintage), id: observation.id })),
    { now },
  );
}

export function mapSourceRow(row: Row): MarketSourceStatus {
  const requiredEnv = (row.required_env as string[] | null) ?? sourceDefinition(String(row.id))?.requiredEnv ?? [];
  return {
    id: String(row.id),
    name: String(row.name),
    kind: String(row.kind),
    access: String(row.access),
    homepage: str(row.homepage),
    licenseNote: String(row.license_note ?? ''),
    // Jamais stockée en base : toujours celle du registre.
    attribution: sourceDefinition(String(row.id))?.attribution ?? null,
    requiredEnv,
    configured: isEnvConfigured(requiredEnv),
    enabled: row.enabled !== false,
    lastSyncAt: str(row.last_sync_at),
    lastStatus: (row.last_status as SyncStatus | null) ?? null,
    lastError: str(row.last_error),
    observationsCount: num(row.observations_count) ?? 0,
  };
}

/**
 * Erreur de source montrée au public (#253) : un code ou un libellé générique,
 * jamais le message brut (adresse de flux, variables). Le détail reste à l'admin.
 */
export function publicSourceError(error: string | null): string | null {
  if (!error) return null;
  const http = /\bHTTP (\d{3})\b/.exec(error);
  if (http) return `HTTP ${http[1]}`;
  if (/délai dépassé|budget de temps/i.test(error)) return 'délai dépassé';
  if (/erreur réseau/i.test(error)) return 'erreur réseau';
  if (/non configurée/i.test(error)) return 'non configurée';
  return 'erreur de synchronisation';
}

/**
 * Échecs d'affilée par source, d'après les passages du plus récent au plus ancien.
 * Un passage en cours ou ignoré (source non configurée) ne casse pas la série ; un succès ou un partiel la ferme.
 */
export function consecutiveFailures(runs: Row[]): Map<string, number> {
  const counts = new Map<string, number>();
  const closed = new Set<string>();
  for (const run of runs) {
    const id = String(run.source_id);
    if (closed.has(id) || run.status === 'en_cours' || run.status === 'ignore') continue;
    if (run.status === 'echec') counts.set(id, (counts.get(id) ?? 0) + 1);
    else closed.add(id);
  }
  return counts;
}

export function publicSourceStatus(source: MarketSourceStatus): MarketSourceStatus {
  return { ...source, lastError: publicSourceError(source.lastError) };
}

export function mapSyncRun(row: Row): SyncRunSummary {
  return {
    id: str(row.id),
    sourceId: String(row.source_id),
    status: row.status as SyncStatus,
    startedAt: String(row.started_at),
    finishedAt: str(row.finished_at),
    itemsFetched: num(row.items_fetched) ?? 0,
    itemsInserted: num(row.items_inserted) ?? 0,
    itemsUpdated: num(row.items_updated) ?? 0,
    itemsRejected: num(row.items_rejected) ?? 0,
    rejectionReasons: (row.rejection_reasons as Record<string, number> | null) ?? {},
    error: str(row.error),
    // Colonne ajoutée par 20261019000300_journal_pipeline.sql : absente avant migration.
    steps: parsePipelineSteps(row.steps),
  };
}

/**
 * Séries d'indices (base 100) avec variations 30 jours et 12 mois : écart
 * entre le dernier point et le dernier point antérieur ou égal à la date
 * cible ; null si la série ne remonte pas assez loin.
 */
export function buildIndexSeries(rows: Row[]): MarketIndexSeries[] {
  const byCode = new Map<string, { date: string; value: number; constituents: number }[]>();
  for (const row of rows) {
    const code = String(row.index_code);
    const list = byCode.get(code) ?? [];
    list.push({ date: String(row.point_date), value: num(row.value) ?? 0, constituents: num(row.constituents) ?? 0 });
    byCode.set(code, list);
  }
  const change = (points: { date: string; value: number }[], days: number): number | null => {
    const last = points[points.length - 1];
    if (!last) return null;
    const target = new Date(Date.parse(`${last.date}T00:00:00Z`) - days * 86_400_000).toISOString().slice(0, 10);
    const reference = [...points].reverse().find((p) => p.date <= target);
    if (!reference || reference.value === 0) return null;
    return Math.round((last.value / reference.value - 1) * 10_000) / 100;
  };
  return [...byCode.entries()]
    .map(([code, points]) => {
      points.sort((a, b) => a.date.localeCompare(b.date));
      return {
        code,
        label: INDEX_LABELS[code] ?? code,
        points,
        latest: points.length ? points[points.length - 1].value : null,
        change30dPct: change(points, 30),
        change12mPct: change(points, 365),
      };
    })
    .sort((a, b) => (a.code === 'PB-ALL' ? -1 : b.code === 'PB-ALL' ? 1 : a.code.localeCompare(b.code)));
}

/**
 * Indices non publiés faute de vins cotés (#252), à partir des vins cotés du
 * jour (synthèses éligibles fondées sur des ventes conclues) : même périmètre
 * que `refresh_market_indices()` (PB-ALL, une série par région, PB-ES).
 * PB-ALL est toujours listé quand il manque ; les autres indices dès qu'ils
 * comptent au moins un vin coté. Les indices publiés (`published`) sont exclus.
 */
export function unavailableIndices(
  rated: { region: string | null; country?: string | null }[],
  published: Iterable<string>,
  required = MIN_INDEX_CONSTITUENTS,
): MarketIndexUnavailable[] {
  const counts = new Map<string, number>([['PB-ALL', 0]]);
  const bump = (code: string) => counts.set(code, (counts.get(code) ?? 0) + 1);
  for (const wine of rated) {
    bump('PB-ALL');
    const region = (wine.region ?? 'Autre') as Region;
    bump(`PB-${region.toUpperCase()}`);
    const country = wine.country ?? REGION_INFO[region]?.country ?? null;
    if (country === 'ES') bump('PB-ES');
  }
  const done = new Set(published);
  return [...counts.entries()]
    .filter(([code, constituents]) => !done.has(code) && constituents < required && (code === 'PB-ALL' || constituents > 0))
    .map(([code, constituents]) => ({ code, label: INDEX_LABELS[code] ?? code, constituents, required }))
    .sort((a, b) => (a.code === 'PB-ALL' ? -1 : b.code === 'PB-ALL' ? 1 : a.code.localeCompare(b.code)));
}

function emptyPage<T>(params: { page?: number; pageSize?: number }): Paginated<T> {
  return page<T>([], 0, params.page ?? 1, params.pageSize ?? 20);
}

export { page as paginate };

const logger = new Logger('MarketQueryService');

/** Lignes lues au plus pour classer une recherche par pertinence (limite PostgREST par défaut). */
export const SEARCH_ROWS_MAX = 1000;

/** Régions d'un filtre `country` (codes de la taxonomie). */
export function countryRegions(country: string): Region[] {
  return regionsOfCountry(country as RegionCountry);
}

/** Alias usuels d'un vin (`wines.metadata.aliases`). */
function aliasesOf(metadata: unknown): string[] {
  const aliases = (metadata as { aliases?: unknown } | null)?.aliases;
  return Array.isArray(aliases) ? aliases.filter((alias): alias is string => typeof alias === 'string') : [];
}

/**
 * Lecture des données de marché (contrat `contract.ts`). Deux
 * implémentations : `MarketQueryService` (Supabase) et
 * `MemoryMarketQueries` (stockage en mémoire, Supabase non configuré).
 */
export interface MarketQueries {
  readonly storage: MarketStorage;
  sources(): Promise<MarketSourceStatus[]>;
  overview(): Promise<MarketOverview>;
  listWines(params?: ListMarketWinesParams): Promise<Paginated<MarketWine>>;
  wineDetail(wineVintageId: string): Promise<MarketWineDetail>;
  auctions(params?: ListAuctionsParams): Promise<AuctionsPage>;
  syncRuns(params?: { sourceId?: string; limit?: number }): Promise<SyncRunSummary[]>;
}

/**
 * Lecture publique des données de marché (vues `market_wines`,
 * `auction_results`, tables d'indices et de sources). Sans base configurée,
 * délègue au stockage en mémoire s'il est fourni (`storage: 'memoire'`),
 * sinon renvoie des réponses vides bien formées (`databaseConfigured: false`)
 * — jamais d'exception, jamais de donnée inventée.
 */
export class MarketQueryService implements MarketQueries {
  constructor(
    private readonly clientFactory: () => SupabaseClient = supabaseAdmin,
    private readonly isConfigured: () => boolean = databaseConfigured,
    private readonly fallback: MarketQueries | null = null,
  ) {}

  get storage(): MarketStorage {
    if (this.isConfigured()) return 'supabase';
    return this.fallback?.storage ?? 'aucun';
  }

  private get db(): SupabaseClient {
    return this.clientFactory();
  }

  async sources(): Promise<MarketSourceStatus[]> {
    if (!this.isConfigured()) return this.fallback ? this.fallback.sources() : SOURCE_REGISTRY.map(staticSourceStatus);
    const rows = (assertDb(await this.db.from('market_sources').select('*').order('id'), 'market_sources') ?? []) as Row[];
    const failures = consecutiveFailures((assertDb(await this.db.from('sync_runs').select('source_id, status').order('started_at', { ascending: false }).limit(500), 'sync_runs') ?? []) as Row[]);
    const byId = new Map(rows.map((row) => [String(row.id), { ...mapSourceRow(row), consecutiveFailures: failures.get(String(row.id)) ?? 0 }]));
    // Ordre du registre (change, référentiel, prix…), sources ajoutées en base à la fin.
    const ordered = SOURCE_REGISTRY.map((def) => byId.get(def.id) ?? staticSourceStatus(def));
    for (const [id, status] of byId) if (!sourceDefinition(id)) ordered.push(status);
    return ordered;
  }

  async overview(): Promise<MarketOverview> {
    if (!this.isConfigured() && this.fallback) return this.fallback.overview();
    const asOf = new Date().toISOString();
    const sources = await this.sources();
    const sourceTotals = { sourcesConfigured: sources.filter((s) => s.configured).length, sourcesTotal: sources.length };
    if (!this.isConfigured()) {
      return {
        databaseConfigured: false,
        storage: 'aucun',
        asOf,
        totals: { wines: 0, vintages: 0, eligibleVintages: 0, observations: 0, auctionResults12m: 0, ...sourceTotals },
        indices: [],
        unavailableIndices: [],
        topMovers: { up: [], down: [] },
        latestAuctions: [],
        latestPrices: [],
        sources,
      };
    }
    const yearAgo = new Date(Date.now() - 365 * 86_400_000).toISOString();
    const indexSince = new Date(Date.now() - 400 * 86_400_000).toISOString().slice(0, 10);
    const count = async (label: string, query: PromiseLike<{ count: number | null; error: { message: string; code?: string } | null }>) => {
      const { count: value, error } = await query;
      assertDb({ data: null, error }, label);
      return value ?? 0;
    };
    const [wines, vintages, eligibleVintages, observations, auctionResults12m, indexRows, rated, up, down, latest, prices] = await Promise.all([
      count('wines', this.db.from('wines').select('id', { count: 'exact', head: true })),
      count('wine_vintages', this.db.from('wine_vintages').select('id', { count: 'exact', head: true })),
      count('wine_market_summary', this.db.from('wine_market_summary').select('wine_vintage_id', { count: 'exact', head: true }).eq('is_eligible', true)),
      count('market_observations', this.db.from('market_observations').select('id', { count: 'exact', head: true }).eq('excluded', false)),
      count('auction_results', this.db.from('auction_results').select('id', { count: 'exact', head: true }).gte('observed_at', yearAgo)),
      this.db.from('market_index_points').select('index_code, point_date, value, constituents').gte('point_date', indexSince).order('point_date').limit(5000),
      // Vins cotés du jour : « indice indisponible : X vins cotés, N requis » (#252).
      this.db.from('market_wines').select('region, country').eq('is_eligible', true).eq('basis', 'ventes-comparables').limit(20_000),
      this.db.from('market_wines').select('*').eq('is_eligible', true).gt('trend_12m_pct', 0).order('trend_12m_pct', { ascending: false }).limit(5),
      this.db.from('market_wines').select('*').eq('is_eligible', true).lt('trend_12m_pct', 0).order('trend_12m_pct', { ascending: true }).limit(5),
      this.db.from('auction_results').select('*').order('observed_at', { ascending: false }).limit(10),
      this.db
        .from('market_observations')
        .select('*, wine_vintages!inner(vintage, wines!inner(name, region, wine_type))')
        .eq('excluded', false)
        .order('observed_at', { ascending: false })
        .limit(12),
    ]);
    const indices = buildIndexSeries((assertDb(indexRows, 'market_index_points') ?? []) as Row[]);
    const ratedRows = (assertDb(rated, 'market_wines (vins cotés)') ?? []) as Row[];
    return {
      databaseConfigured: true,
      storage: 'supabase',
      asOf,
      totals: { wines, vintages, eligibleVintages, observations, auctionResults12m, ...sourceTotals },
      indices,
      unavailableIndices: unavailableIndices(
        ratedRows.map((row) => ({ region: str(row.region), country: str(row.country) })),
        indices.map((index) => index.code),
      ),
      topMovers: {
        up: ((assertDb(up, 'market_wines (hausses)') ?? []) as Row[]).map(mapMarketWine),
        down: ((assertDb(down, 'market_wines (baisses)') ?? []) as Row[]).map(mapMarketWine),
      },
      latestAuctions: ((assertDb(latest, 'auction_results') ?? []) as Row[]).map(mapAuction),
      latestPrices: ((assertDb(prices, 'market_observations (derniers prix)') ?? []) as Row[]).map(flattenObservationRow).map(mapAuction),
      sources,
    };
  }

  async listWines(params: ListMarketWinesParams = {}): Promise<Paginated<MarketWine>> {
    const pageNumber = params.page ?? 1;
    const pageSize = params.pageSize ?? 20;
    if (!this.isConfigured()) return this.fallback ? this.fallback.listWines(params) : emptyPage(params);

    let rankedWineIds: string[] | null = null;
    const search = params.search ? normalizeWineName(params.search) : '';
    if (search) {
      // Recherche tolérante (accents, fautes) via l'index trigrammes.
      const hits = (assertDb(await this.db.rpc('search_wines', { query: search, max_results: 100 }), 'search_wines') ?? []) as Row[];
      if (hits.length === 0) return page([], 0, pageNumber, pageSize);
      const ids = hits.map((hit) => String(hit.wine_id));
      // Alias usuels (« DRC », « Yquem ») : un alias identique compte comme le nom.
      const aliasRows = (assertDb(await this.db.from('wines').select('id, metadata').in('id', ids), 'wines (alias)') ?? []) as Row[];
      const aliases = new Map(aliasRows.map((row) => [String(row.id), aliasesOf(row.metadata)]));
      rankedWineIds = rankSearchHits(
        search,
        hits.map((hit) => ({
          wineId: String(hit.wine_id),
          wineName: String(hit.wine_name ?? ''),
          similarity: num(hit.similarity) ?? 0,
          aliases: aliases.get(String(hit.wine_id)) ?? [],
        })),
      );
    }

    let query = this.db.from('market_wines').select('*', { count: 'exact' });
    if (params.eligibleOnly !== false) query = query.eq('is_eligible', true);
    if (params.region) query = query.eq('region', params.region);
    if (params.wineType) query = query.eq('wine_type', params.wineType);
    if (params.vintage) query = query.eq('vintage', params.vintage);
    if (rankedWineIds) query = query.in('wine_id', rankedWineIds);
    const column = WINE_SORT_COLUMNS[params.sortBy ?? 'estimateMid'];
    const ascending = (params.sortOrder ?? (params.sortBy === 'wineName' ? 'asc' : 'desc')) === 'asc';
    query = query.order(column, { ascending, nullsFirst: false }).order('wine_vintage_id');
    const from = (pageNumber - 1) * pageSize;

    if (rankedWineIds && !params.sortBy) {
      // Tri par pertinence (#260) : classement en mémoire, puis découpage de la page.
      const result = await query.range(0, SEARCH_ROWS_MAX - 1);
      const rows = orderByRelevance((assertDb(result, 'market_wines') ?? []) as Row[], rankedWineIds, (row) => String(row.wine_id));
      return page(rows.slice(from, from + pageSize).map(mapMarketWine), result.count ?? rows.length, pageNumber, pageSize);
    }

    const result = await query.range(from, from + pageSize - 1);
    const rows = (assertDb(result, 'market_wines') ?? []) as Row[];
    return page(rows.map(mapMarketWine), result.count ?? rows.length, pageNumber, pageSize);
  }

  async wineDetail(wineVintageId: string): Promise<MarketWineDetail> {
    if (!UUID.test(wineVintageId)) throw apiError('millesime-introuvable');
    if (!this.isConfigured()) {
      if (this.fallback) return this.fallback.wineDetail(wineVintageId);
      throw apiError('millesime-introuvable');
    }
    const [wine, history, observations] = await Promise.all([
      this.db.from('market_wines').select('*').eq('wine_vintage_id', wineVintageId).maybeSingle(),
      this.db
        .from('wine_valuations')
        .select('as_of, basis, estimate_low, estimate_mid, estimate_high, comparables_count')
        .eq('wine_vintage_id', wineVintageId)
        .order('as_of', { ascending: true })
        .limit(500),
      this.db
        .from('market_observations')
        .select('*, market_sources(name)')
        .eq('wine_vintage_id', wineVintageId)
        .eq('excluded', false)
        .order('observed_at', { ascending: false })
        .limit(500),
    ]);
    const wineRow = assertDb(wine, 'market_wines (détail)') as Row | null;
    if (!wineRow) throw apiError('millesime-introuvable');
    const valuationHistory: ValuationPoint[] = ((assertDb(history, 'wine_valuations') ?? []) as Row[]).map((row) => ({
      asOf: String(row.as_of),
      basis: row.basis as ValuationBasis,
      low: num(row.estimate_low),
      mid: num(row.estimate_mid),
      high: num(row.estimate_high),
      comparablesCount: num(row.comparables_count) ?? 0,
    }));
    const list = ((assertDb(observations, 'market_observations (détail)') ?? []) as Row[]).map(mapObservation);
    const marketWine = mapMarketWine(wineRow);
    return {
      wine: marketWine,
      valuationHistory,
      sales: list.filter((o) => REALIZED.has(o.kind)),
      offers: list.filter((o) => OFFER_KINDS.has(o.kind)),
      listings: list.filter((o) => o.kind === 'annonce_marketplace'),
      explainableEstimate: explainableEstimateOf(list, marketWine.vintage),
    };
  }

  async auctions(params: ListAuctionsParams = {}): Promise<AuctionsPage> {
    const pageNumber = params.page ?? 1;
    const pageSize = params.pageSize ?? 20;
    if (!this.isConfigured()) return this.fallback ? this.fallback.auctions(params) : { ...emptyPage<AuctionResult>(params), regionCounts: null };
    let query = this.db.from('auction_results').select('*', { count: 'exact' });
    if (params.region) query = query.eq('region', params.region);
    else if (params.country) query = query.in('region', countryRegions(params.country));
    if (params.wineType) query = query.eq('wine_type', params.wineType);
    if (params.sourceId) query = query.eq('source_id', params.sourceId);
    if (params.from) query = query.gte('observed_at', params.from);
    const from = (pageNumber - 1) * pageSize;
    const [result, regionCounts] = await Promise.all([
      query.order('observed_at', { ascending: false }).order('id').range(from, from + pageSize - 1),
      this.auctionRegionCounts(),
    ]);
    const rows = (assertDb(result, 'auction_results') ?? []) as Row[];
    return { ...page(rows.map(mapAuction), result.count ?? rows.length, pageNumber, pageSize), regionCounts };
  }

  /**
   * Adjudications par région (`auction_region_counts()`, #260). Fonction SQL
   * absente (code déployé avant la migration) : null, les onglets s'affichent
   * sans compteur plutôt que la liste en erreur.
   */
  private async auctionRegionCounts(): Promise<Record<string, number> | null> {
    const { data, error } = await this.db.rpc('auction_region_counts');
    if (error) {
      logger.warn(`auction_region_counts indisponible : ${error.message}`);
      return null;
    }
    const counts: Record<string, number> = {};
    for (const row of (data ?? []) as Row[]) counts[String(row.region)] = num(row.auctions) ?? 0;
    return counts;
  }

  async syncRuns(params: { sourceId?: string; limit?: number } = {}): Promise<SyncRunSummary[]> {
    if (!this.isConfigured()) return this.fallback ? this.fallback.syncRuns(params) : [];
    let query = this.db.from('sync_runs').select('*').order('started_at', { ascending: false }).limit(params.limit ?? 50);
    if (params.sourceId) query = query.eq('source_id', params.sourceId);
    return ((assertDb(await query, 'sync_runs') ?? []) as Row[]).map(mapSyncRun);
  }
}
