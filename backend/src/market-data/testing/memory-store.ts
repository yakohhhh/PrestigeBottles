import { randomUUID } from 'node:crypto';
import type { SyncStatus } from '../contract';
import { matchKey } from '../normalize';
import { SOURCE_REGISTRY } from '../registry';
import {
  AppellationRow,
  MarketStore,
  NewAppellation,
  NewProducer,
  NewWine,
  ObservationInsert,
  ProducerRow,
  RunFinish,
  SourceRow,
  SummaryObservation,
  SummaryRow,
  ValuationRow,
  WineIndexEntry,
  WineSearchHit,
} from '../store';
import type { FxRateRecord, TrackedWine } from '../types';

/** Double en mémoire de `MarketStore`, réservé aux tests (aucun accès réseau). */
export class MemoryMarketStore extends MarketStore {
  sources: SourceRow[] = SOURCE_REGISTRY.map((s) => ({
    id: s.id,
    name: s.name,
    kind: s.kind,
    access: s.access,
    homepage: s.homepage,
    requiredEnv: [...s.requiredEnv],
    produces: [...s.produces],
    licenseNote: s.licenseNote,
    enabled: true,
    syncIntervalMinutes: s.syncIntervalMinutes,
    lastSyncAt: null,
    lastStatus: null,
    lastError: null,
    observationsCount: 0,
  }));
  runs: ({ id: string; sourceId: string; triggeredBy: string; startedAt: string } & Partial<Omit<RunFinish, 'status'>> & { status: SyncStatus })[] = [];
  fx: FxRateRecord[] = [];
  producers: (ProducerRow & { kind?: string; region?: string; country?: string })[] = [];
  appellations: AppellationRow[] = [];
  wines: (WineIndexEntry & { wineType?: string; region?: string; isTracked?: boolean })[] = [];
  observations: (ObservationInsert & { id: string; excluded: boolean; ingested_at: string })[] = [];
  summaries = new Map<string, SummaryRow>();
  valuations: ValuationRow[] = [];
  criticScores = new Map<string, { score: number; source: string }>();
  indexRefreshes = 0;
  /** Résultats imposés à `searchWines` (similarité trigramme simulée). */
  searchResults: WineSearchHit[] = [];

  /** Ajoute un vin (et ses millésimes) au référentiel simulé. */
  addWine(input: { name: string; producer: string; vintages?: string[]; lwin7?: string; aliases?: string[]; tracked?: boolean }): WineIndexEntry {
    let producer = this.producers.find((p) => matchKey(p.name) === matchKey(input.producer));
    if (!producer) {
      producer = { id: randomUUID(), name: input.producer, slug: matchKey(input.producer).replace(/ /g, '-'), wikidataId: null };
      this.producers.push(producer);
    }
    const entry = {
      wineId: randomUUID(),
      name: input.name,
      slug: matchKey(input.name).replace(/ /g, '-'),
      producerId: producer.id,
      producerName: producer.name,
      lwin7: input.lwin7 ?? null,
      classification: null,
      aliases: input.aliases ?? [],
      vintages: (input.vintages ?? []).map((vintage) => ({ id: randomUUID(), vintage, lwin11: null })),
      isTracked: input.tracked ?? true,
    };
    this.wines.push(entry);
    return entry;
  }

  async listSources(): Promise<SourceRow[]> {
    return this.sources.map((s) => ({ ...s }));
  }
  async failStaleRuns(startedBeforeIso: string): Promise<number> {
    let count = 0;
    for (const run of this.runs) {
      if (run.status === 'en_cours' && run.startedAt < startedBeforeIso) {
        run.status = 'echec';
        count += 1;
      }
    }
    return count;
  }
  async hasRunningRun(sourceId: string, startedAfterIso: string): Promise<boolean> {
    return this.runs.some((r) => r.sourceId === sourceId && r.status === 'en_cours' && r.startedAt >= startedAfterIso);
  }
  async startRun(sourceId: string, triggeredBy: string): Promise<{ id: string; startedAt: string }> {
    const run = { id: randomUUID(), sourceId, triggeredBy, startedAt: new Date().toISOString(), status: 'en_cours' as SyncStatus };
    this.runs.push(run);
    return { id: run.id, startedAt: run.startedAt };
  }
  async finishRun(runId: string, finish: RunFinish): Promise<{ finishedAt: string }> {
    const run = this.runs.find((r) => r.id === runId);
    if (run) Object.assign(run, finish);
    return { finishedAt: new Date().toISOString() };
  }
  async updateSource(sourceId: string, patch: { lastSyncAt?: string; lastStatus: SourceRow['lastStatus']; lastError: string | null }): Promise<void> {
    const source = this.sources.find((s) => s.id === sourceId);
    if (!source) return;
    if (patch.lastSyncAt) source.lastSyncAt = patch.lastSyncAt;
    source.lastStatus = patch.lastStatus;
    source.lastError = patch.lastError;
  }
  async refreshObservationCount(sourceId: string): Promise<void> {
    const source = this.sources.find((s) => s.id === sourceId);
    if (source) source.observationsCount = this.observations.filter((o) => o.source_id === sourceId).length;
  }
  async findFxRate(currency: string, day: string, maxAgeDays: number): Promise<{ date: string; rate: number } | null> {
    const oldest = new Date(Date.parse(`${day}T00:00:00Z`) - maxAgeDays * 86_400_000).toISOString().slice(0, 10);
    const hit = this.fx
      .filter((r) => r.currency === currency && r.date <= day && r.date >= oldest)
      .sort((a, b) => b.date.localeCompare(a.date))[0];
    return hit ? { date: hit.date, rate: hit.ratePerEur } : null;
  }
  async upsertFxRates(rates: FxRateRecord[]): Promise<number> {
    for (const rate of rates) {
      this.fx = this.fx.filter((r) => !(r.currency === rate.currency && r.date === rate.date));
      this.fx.push(rate);
    }
    return rates.length;
  }
  async latestFxRates(): Promise<Record<string, number>> {
    const out: Record<string, number> = { EUR: 1 };
    for (const rate of [...this.fx].sort((a, b) => b.date.localeCompare(a.date))) out[rate.currency] ??= rate.ratePerEur;
    return out;
  }
  async loadProducers(): Promise<ProducerRow[]> {
    return this.producers.map(({ id, name, slug, wikidataId }) => ({ id, name, slug, wikidataId }));
  }
  async insertProducers(rows: NewProducer[]): Promise<ProducerRow[]> {
    const out: ProducerRow[] = [];
    for (const row of rows) {
      if (this.producers.some((p) => p.slug === row.slug)) continue;
      const producer = { id: randomUUID(), name: row.name, slug: row.slug, wikidataId: row.wikidataId ?? null, kind: row.kind, region: row.region, country: row.country };
      this.producers.push(producer);
      out.push({ id: producer.id, name: producer.name, slug: producer.slug, wikidataId: producer.wikidataId });
    }
    return out;
  }
  async updateProducer(id: string, patch: { wikidataId?: string }): Promise<void> {
    const producer = this.producers.find((p) => p.id === id);
    if (producer && patch.wikidataId) producer.wikidataId = patch.wikidataId;
  }
  async loadAppellations(): Promise<AppellationRow[]> {
    return [...this.appellations];
  }
  async insertAppellations(rows: NewAppellation[]): Promise<AppellationRow[]> {
    const out = rows.map((row) => ({ id: randomUUID(), name: row.name }));
    this.appellations.push(...out);
    return out;
  }
  async loadWineIndex(): Promise<WineIndexEntry[]> {
    return this.wines.map((w) => ({ ...w, vintages: w.vintages.map((v) => ({ ...v })) }));
  }
  async insertWines(rows: NewWine[]): Promise<{ id: string; slug: string }[]> {
    const out: { id: string; slug: string }[] = [];
    for (const row of rows) {
      if (this.wines.some((w) => w.slug === row.slug)) continue;
      const producer = this.producers.find((p) => p.id === row.producerId);
      const entry = {
        wineId: randomUUID(),
        name: row.name,
        slug: row.slug,
        producerId: row.producerId,
        producerName: producer?.name ?? '',
        lwin7: row.lwin7,
        classification: row.classification,
        aliases: [],
        vintages: [],
        wineType: row.wineType,
        region: row.region,
        isTracked: true,
      };
      this.wines.push(entry);
      out.push({ id: entry.wineId, slug: entry.slug });
    }
    return out;
  }
  async updateWine(id: string, patch: { lwin7?: string; classification?: string }): Promise<void> {
    const wine = this.wines.find((w) => w.wineId === id);
    if (wine && patch.lwin7) wine.lwin7 = patch.lwin7;
    if (wine && patch.classification) wine.classification = patch.classification;
  }
  async ensureVintage(wineId: string, vintage: string): Promise<string> {
    const wine = this.wines.find((w) => w.wineId === wineId);
    if (!wine) throw new Error('vin inconnu');
    const existing = wine.vintages.find((v) => v.vintage === vintage);
    if (existing) return existing.id;
    const created = { id: randomUUID(), vintage, lwin11: null };
    wine.vintages.push(created);
    return created.id;
  }
  async searchWines(): Promise<WineSearchHit[]> {
    return this.searchResults;
  }
  async updateCriticScores(updates: { wineVintageId: string; score: number; source: string }[]): Promise<number> {
    for (const u of updates) this.criticScores.set(u.wineVintageId, { score: u.score, source: u.source });
    return updates.length;
  }
  async listTrackedWines(limit: number): Promise<TrackedWine[]> {
    const out: TrackedWine[] = [];
    for (const wine of this.wines.filter((w) => w.isTracked !== false)) {
      for (const v of wine.vintages) {
        out.push({ wineVintageId: v.id, wineId: wine.wineId, wineName: wine.name, producerName: wine.producerName, vintage: v.vintage, lwin7: wine.lwin7, lwin11: v.lwin11 });
      }
    }
    return out.slice(0, limit);
  }
  async existingDedupKeys(keys: string[]): Promise<Set<string>> {
    const known = new Set(this.observations.map((o) => o.dedup_key));
    return new Set(keys.filter((k) => known.has(k)));
  }
  async upsertObservations(rows: ObservationInsert[]): Promise<void> {
    for (const row of rows) {
      const index = this.observations.findIndex((o) => o.dedup_key === row.dedup_key);
      const stored = { ...row, id: index >= 0 ? this.observations[index].id : randomUUID(), excluded: false, ingested_at: new Date().toISOString() };
      if (index >= 0) this.observations[index] = stored;
      else this.observations.push(stored);
    }
  }
  async loadObservations(vintageIds: string[]): Promise<SummaryObservation[]> {
    const wanted = new Set(vintageIds);
    return this.observations
      .filter((o) => wanted.has(o.wine_vintage_id) && !o.excluded)
      .map((o) => ({
        id: o.id,
        wineVintageId: o.wine_vintage_id,
        sourceId: o.source_id,
        kind: o.kind,
        priceEur: o.price_eur,
        priceEur75cl: o.price_eur_75cl,
        format: o.format,
        observedAt: o.observed_at,
        venue: o.venue,
        provenance: o.provenance,
        externalRef: o.external_ref,
        includesBuyerPremium: o.includes_buyer_premium,
        buyerPremiumPct: o.buyer_premium_pct,
        stat: typeof o.raw.stat === 'string' ? o.raw.stat : null,
      }));
  }
  async vintagesWithObservationsSince(sourceId: string, sinceIso: string | null): Promise<string[]> {
    return [...new Set(this.observations.filter((o) => o.source_id === sourceId && (!sinceIso || o.ingested_at >= sinceIso)).map((o) => o.wine_vintage_id))];
  }
  async staleSummaryVintages(computedBeforeIso: string, limit: number): Promise<string[]> {
    return [...this.summaries.values()].filter((s) => s.computed_at < computedBeforeIso).slice(0, limit).map((s) => s.wine_vintage_id);
  }
  async upsertSummaries(rows: SummaryRow[]): Promise<void> {
    for (const row of rows) this.summaries.set(row.wine_vintage_id, row);
  }
  async insertValuations(rows: ValuationRow[]): Promise<void> {
    for (const row of rows) {
      if (!this.valuations.some((v) => v.wine_vintage_id === row.wine_vintage_id && v.evidence_hash === row.evidence_hash)) this.valuations.push(row);
    }
  }
  async refreshIndices(): Promise<number> {
    this.indexRefreshes += 1;
    return 1;
  }
}
