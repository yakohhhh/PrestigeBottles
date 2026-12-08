import { NotFoundException } from '@nestjs/common';
import {
  REALIZED_KINDS,
  type AuctionsPage,
  type ListAuctionsParams,
  type ListMarketWinesParams,
  type MarketOverview,
  type MarketSourceStatus,
  type MarketWine,
  type MarketWineDetail,
  type ObservationKind,
  type Paginated,
  type SyncRunSummary,
  type ValuationBasis,
} from './contract';
import {
  buildIndexSeries,
  countryRegions,
  explainableEstimateOf,
  mapAuction,
  mapMarketWine,
  mapObservation,
  mapSourceRow,
  mapSyncRun,
  paginate,
  unavailableIndices,
  WINE_SORT_COLUMNS,
  type MarketQueries,
} from './market-query.service';
import type { MemoryMarketStore, MemoryObservation, MemoryWine } from './memory-store';
import { normalizeWineName } from './normalize';
import { orderByRelevance, rankSearchHits } from './search-relevance';
import { SOURCE_REGISTRY, sourceDefinition, sourceName } from './registry';
import { summaryIsEligible } from './summary';

type Row = Record<string, unknown>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const OFFER_KINDS = new Set<ObservationKind>(['prix_marchand', 'offre_bourse', 'demande_bourse']);
const REALIZED = new Set<ObservationKind>(REALIZED_KINDS);
const AUCTION_KINDS = new Set<ObservationKind>(['enchere_marteau', 'enchere_frais_inclus']);
const DAY = 86_400_000;

/** Comparaison « order by … nulls last » : null toujours en fin, quel que soit le sens. */
function compareValues(a: unknown, b: unknown, ascending: boolean): number {
  const aNull = a === null || a === undefined;
  const bNull = b === null || b === undefined;
  if (aNull || bNull) return aNull === bNull ? 0 : aNull ? 1 : -1;
  const order = typeof a === 'number' && typeof b === 'number' ? a - b : String(a).localeCompare(String(b), 'fr');
  return ascending ? order : -order;
}

/**
 * Lecture des données de marché depuis le stockage en mémoire : mêmes
 * réponses que les vues Supabase (`market_wines`, `auction_results`…), mêmes
 * fonctions de projection vers le contrat. `databaseConfigured: false`,
 * `storage: 'memoire'`.
 */
export class MemoryMarketQueries implements MarketQueries {
  readonly storage = 'memoire' as const;

  constructor(
    private readonly store: MemoryMarketStore,
    /** Date de référence de l'estimation explicable (figée par la démonstration). */
    private readonly now: () => Date = () => new Date(),
  ) {}

  // ── Vues ──────────────────────────────────────────────────────────────────

  /** Équivalent de la vue `market_wines` (une ligne par millésime). */
  private marketWineRows(): Row[] {
    const producers = new Map(this.store.producers.map((p) => [p.id, p]));
    const appellations = new Map(this.store.appellations.map((a) => [a.id, a]));
    const rows: Row[] = [];
    for (const wine of this.store.wines) {
      for (const vintage of wine.vintages) {
        const summary = this.store.summaries.get(vintage.id);
        rows.push({
          wine_vintage_id: vintage.id,
          wine_id: wine.wineId,
          wine_slug: wine.slug,
          wine_name: wine.name,
          vintage: vintage.vintage,
          wine_type: wine.wineType ?? 'vin_rouge',
          region: wine.region ?? 'Autre',
          country: wine.country ?? 'FR',
          classification: wine.classification,
          lwin7: wine.lwin7,
          lwin11: vintage.lwin11,
          producer_name: producers.get(wine.producerId)?.name ?? wine.producerName,
          appellation_name: wine.appellationId ? (appellations.get(wine.appellationId)?.name ?? null) : null,
          drink_from: vintage.drinkFrom ?? null,
          drink_to: vintage.drinkTo ?? null,
          critic_score: this.store.criticScores.get(vintage.id)?.score ?? null,
          ...(summary ?? {}),
          is_eligible: summaryIsEligible(summary),
          computed_at: summary?.computed_at ?? null,
        });
      }
    }
    return rows;
  }

  private wineOfVintage(): Map<string, { wine: MemoryWine; vintage: string }> {
    const out = new Map<string, { wine: MemoryWine; vintage: string }>();
    for (const wine of this.store.wines) for (const v of wine.vintages) out.set(v.id, { wine, vintage: v.vintage });
    return out;
  }

  /** Équivalent de la vue `auction_results` (enchères non exclues). */
  private auctionRows(): Row[] {
    return this.observationRows((kind) => AUCTION_KINDS.has(kind));
  }

  /** Observations non exclues avec le nom du vin, plus récentes d'abord. */
  private observationRows(keep: (kind: ObservationKind) => boolean = () => true): Row[] {
    const vintages = this.wineOfVintage();
    const rows: Row[] = [];
    for (const o of this.store.observations) {
      if (o.excluded || !keep(o.kind)) continue;
      const hit = vintages.get(o.wine_vintage_id);
      if (!hit) continue;
      rows.push({
        ...o,
        wine_name: hit.wine.name,
        vintage: hit.vintage,
        region: hit.wine.region ?? 'Autre',
        wine_type: hit.wine.wineType ?? 'vin_rouge',
      });
    }
    return rows.sort((a, b) => String(b.observed_at).localeCompare(String(a.observed_at)) || String(a.id).localeCompare(String(b.id)));
  }

  // ── Contrat ───────────────────────────────────────────────────────────────

  async sources(): Promise<MarketSourceStatus[]> {
    const byId = new Map(
      this.store.sources.map((s) => [
        s.id,
        mapSourceRow({
          id: s.id,
          name: s.name,
          kind: s.kind,
          access: s.access,
          homepage: s.homepage,
          license_note: s.licenseNote,
          required_env: s.requiredEnv,
          enabled: s.enabled,
          last_sync_at: s.lastSyncAt,
          last_status: s.lastStatus,
          last_error: s.lastError,
          observations_count: s.observationsCount,
        }),
      ]),
    );
    const ordered = SOURCE_REGISTRY.filter((def) => byId.has(def.id)).map((def) => byId.get(def.id)!);
    for (const [id, status] of byId) if (!sourceDefinition(id)) ordered.push(status);
    return ordered;
  }

  async overview(): Promise<MarketOverview> {
    const now = Date.now();
    const asOf = new Date(now).toISOString();
    const sources = await this.sources();
    const wines = this.marketWineRows().map(mapMarketWine);
    const eligible = wines.filter((w) => w.isEligible);
    const auctions = this.auctionRows();
    const yearAgo = new Date(now - 365 * DAY).toISOString();
    const indexSince = new Date(now - 400 * DAY).toISOString().slice(0, 10);
    const indices = buildIndexSeries(
      this.store.indexPoints
        .filter((p) => p.pointDate >= indexSince)
        .map((p) => ({ index_code: p.indexCode, point_date: p.pointDate, value: p.value, constituents: p.constituents })),
    );
    const movers = (direction: 1 | -1) =>
      eligible
        .filter((w) => w.trend12mPct !== null && w.trend12mPct * direction > 0)
        .sort((a, b) => ((b.trend12mPct ?? 0) - (a.trend12mPct ?? 0)) * direction)
        .slice(0, 5);
    return {
      databaseConfigured: false,
      storage: 'memoire',
      asOf,
      totals: {
        wines: this.store.wines.length,
        vintages: this.store.wines.reduce((sum, w) => sum + w.vintages.length, 0),
        eligibleVintages: eligible.length,
        observations: this.store.observations.filter((o) => !o.excluded).length,
        auctionResults12m: auctions.filter((a) => String(a.observed_at) >= yearAgo).length,
        sourcesConfigured: sources.filter((s) => s.configured).length,
        sourcesTotal: sources.length,
      },
      indices,
      unavailableIndices: unavailableIndices(
        eligible.filter((w) => w.basis === 'ventes-comparables'),
        indices.map((index) => index.code),
      ),
      topMovers: { up: movers(1), down: movers(-1) },
      latestAuctions: auctions.slice(0, 10).map(mapAuction),
      latestPrices: this.observationRows().slice(0, 12).map(mapAuction),
      sources,
    };
  }

  async listWines(params: ListMarketWinesParams = {}): Promise<Paginated<MarketWine>> {
    const pageNumber = params.page ?? 1;
    const pageSize = params.pageSize ?? 20;
    let rows = this.marketWineRows();
    const search = params.search ? normalizeWineName(params.search) : '';
    let rankedWineIds: string[] | null = null;
    if (search) {
      // Même recherche tolérante que `search_wines` (trigrammes), même classement.
      const hits = await this.store.searchWines(search, 100);
      if (hits.length === 0) return paginate([], 0, pageNumber, pageSize);
      const aliases = new Map(this.store.wines.map((wine) => [wine.wineId, wine.aliases]));
      rankedWineIds = rankSearchHits(search, hits.map((hit) => ({ ...hit, aliases: aliases.get(hit.wineId) ?? [] })));
      const ids = new Set(rankedWineIds);
      rows = rows.filter((row) => ids.has(String(row.wine_id)));
    }
    if (params.eligibleOnly !== false) rows = rows.filter((row) => row.is_eligible === true);
    if (params.region) rows = rows.filter((row) => row.region === params.region);
    if (params.wineType) rows = rows.filter((row) => row.wine_type === params.wineType);
    if (params.vintage) rows = rows.filter((row) => row.vintage === params.vintage);
    const column = WINE_SORT_COLUMNS[params.sortBy ?? 'estimateMid'];
    const ascending = (params.sortOrder ?? (params.sortBy === 'wineName' ? 'asc' : 'desc')) === 'asc';
    rows.sort((a, b) => compareValues(a[column], b[column], ascending) || String(a.wine_vintage_id).localeCompare(String(b.wine_vintage_id)));
    if (rankedWineIds && !params.sortBy) rows = orderByRelevance(rows, rankedWineIds, (row) => String(row.wine_id));
    const from = (pageNumber - 1) * pageSize;
    return paginate(rows.slice(from, from + pageSize).map(mapMarketWine), rows.length, pageNumber, pageSize);
  }

  async wineDetail(wineVintageId: string): Promise<MarketWineDetail> {
    if (!UUID.test(wineVintageId)) throw new NotFoundException('Millésime introuvable');
    const row = this.marketWineRows().find((r) => r.wine_vintage_id === wineVintageId);
    if (!row) throw new NotFoundException('Millésime introuvable');
    const valuationHistory = this.store.valuations
      .filter((v) => v.wine_vintage_id === wineVintageId)
      .sort((a, b) => a.as_of.localeCompare(b.as_of))
      .slice(-500)
      .map((v) => ({
        asOf: v.as_of,
        basis: v.basis as ValuationBasis,
        low: v.estimate_low,
        mid: v.estimate_mid,
        high: v.estimate_high,
        comparablesCount: v.comparables_count,
      }));
    const all = this.store.observations
      .filter((o: MemoryObservation) => o.wine_vintage_id === wineVintageId && !o.excluded)
      .sort((a, b) => b.observed_at.localeCompare(a.observed_at) || a.id.localeCompare(b.id))
      .map((o) => mapObservation({ ...o, market_sources: { name: sourceName(o.source_id) } }));
    // Affichage limité à 500 observations ; l'estimation lit tout, comme la synthèse (#194).
    const list = all.slice(0, 500);
    const wine = mapMarketWine(row);
    return {
      wine,
      valuationHistory,
      sales: list.filter((o) => REALIZED.has(o.kind)),
      offers: list.filter((o) => OFFER_KINDS.has(o.kind)),
      listings: list.filter((o) => o.kind === 'annonce_marketplace'),
      explainableEstimate: explainableEstimateOf(all, wine.vintage, this.now()),
    };
  }

  async auctions(params: ListAuctionsParams = {}): Promise<AuctionsPage> {
    const pageNumber = params.page ?? 1;
    const pageSize = params.pageSize ?? 20;
    const all = this.auctionRows();
    const regionCounts: Record<string, number> = {};
    for (const row of all) regionCounts[String(row.region)] = (regionCounts[String(row.region)] ?? 0) + 1;
    let rows = all;
    if (params.region) rows = rows.filter((row) => row.region === params.region);
    else if (params.country) {
      const regions = new Set<string>(countryRegions(params.country));
      rows = rows.filter((row) => regions.has(String(row.region)));
    }
    if (params.wineType) rows = rows.filter((row) => row.wine_type === params.wineType);
    if (params.sourceId) rows = rows.filter((row) => row.source_id === params.sourceId);
    if (params.from) rows = rows.filter((row) => String(row.observed_at) >= params.from!);
    const from = (pageNumber - 1) * pageSize;
    return { ...paginate(rows.slice(from, from + pageSize).map(mapAuction), rows.length, pageNumber, pageSize), regionCounts };
  }

  async syncRuns(params: { sourceId?: string; limit?: number } = {}): Promise<SyncRunSummary[]> {
    return this.store.runs
      .filter((run) => !params.sourceId || run.sourceId === params.sourceId)
      .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
      .slice(0, params.limit ?? 50)
      .map((run) =>
        mapSyncRun({
          id: run.id,
          source_id: run.sourceId,
          status: run.status,
          started_at: run.startedAt,
          finished_at: run.finishedAt ?? null,
          items_fetched: run.itemsFetched ?? 0,
          items_inserted: run.itemsInserted ?? 0,
          items_updated: run.itemsUpdated ?? 0,
          items_rejected: run.itemsRejected ?? 0,
          rejection_reasons: run.rejectionReasons ?? {},
          error: run.error ?? null,
          steps: run.steps ?? [],
        }),
      );
  }
}
