import { randomUUID } from 'node:crypto';
import { MIN_INDEX_CONSTITUENTS, type SyncStatus } from './contract';
import { planDatasetWithdrawal, valuationCitesWithdrawn, withdrawalReport, type DatasetSnapshot, type DatasetWithdrawalReport } from './dataset-withdrawal';
import { matchKey, normalizeWineName, slugify } from './normalize';
import { REFERENTIEL_APPELLATIONS, REFERENTIEL_PRODUCERS, REFERENTIEL_WINES } from './referentiel.data';
import { SOURCE_REGISTRY } from './registry';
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
  vintageKey,
  VintagePair,
  WineIndexEntry,
  WineSearchHit,
} from './store';
import { summaryIsEligible } from './summary';
import type { FxRateRecord, TrackedWine, WineRegionCode } from './types';
import { REGION_INFO } from '../shared/regions';

export interface MemoryProducer extends ProducerRow {
  kind?: string;
  region?: string;
  country?: string;
  website?: string | null;
}

export interface MemoryAppellation extends AppellationRow {
  slug?: string;
  country?: string;
  designation?: string | null;
}

export interface MemoryVintage {
  id: string;
  vintage: string;
  lwin11: string | null;
  drinkFrom?: number | null;
  drinkTo?: number | null;
}

export interface MemoryWine extends WineIndexEntry {
  appellationId?: string | null;
  wineType?: string;
  region?: string;
  country?: string;
  isTracked?: boolean;
  metadata?: Record<string, unknown>;
  vintages: MemoryVintage[];
}

export type MemoryRun = {
  id: string;
  sourceId: string;
  triggeredBy: string;
  startedAt: string;
  finishedAt?: string | null;
  status: SyncStatus;
} & Partial<Omit<RunFinish, 'status'>>;

export type MemoryObservation = ObservationInsert & { id: string; excluded: boolean; exclusion_reason?: string | null; ingested_at: string };

export interface MemoryIndexPoint {
  indexCode: string;
  pointDate: string;
  value: number;
  rawLevel: number;
  constituents: number;
}

/** Plafond d'observations conservées (les plus anciennes ingérées sortent d'abord). */
const MAX_OBSERVATIONS = 200_000;
/** Seuil de similarité de l'opérateur `%` de pg_trgm. */
const TRGM_THRESHOLD = 0.3;

/** Trigrammes au sens de pg_trgm (mots complétés de deux espaces devant, un derrière). */
function trigrams(text: string): Set<string> {
  const set = new Set<string>();
  for (const word of text.split(/[^a-z0-9]+/).filter(Boolean)) {
    const padded = `  ${word} `;
    for (let i = 0; i + 3 <= padded.length; i += 1) set.add(padded.slice(i, i + 3));
  }
  return set;
}

/** `similarity()` de pg_trgm : trigrammes communs / trigrammes distincts. */
export function trigramSimilarity(a: string, b: string): number {
  const left = trigrams(a);
  const right = trigrams(b);
  if (left.size === 0 || right.size === 0) return 0;
  let common = 0;
  for (const gram of left) if (right.has(gram)) common += 1;
  return common / (left.size + right.size - common);
}

function round(value: number, digits: number): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

/**
 * Stockage des données de marché en mémoire du processus, utilisé quand
 * Supabase n'est pas configuré (développement, démonstration) et par les
 * tests. Même contrat que `SupabaseMarketStore` ; données perdues au
 * redémarrage. Les indices (`refresh_market_indices`) et l'éligibilité
 * (colonne générée `is_eligible`) sont recalculés en TypeScript.
 */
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
  runs: MemoryRun[] = [];
  fx: FxRateRecord[] = [];
  producers: MemoryProducer[] = [];
  appellations: MemoryAppellation[] = [];
  wines: MemoryWine[] = [];
  observations: MemoryObservation[] = [];
  summaries = new Map<string, SummaryRow>();
  valuations: ValuationRow[] = [];
  criticScores = new Map<string, { score: number; source: string }>();
  indexPoints: MemoryIndexPoint[] = [];
  indexRefreshes = 0;
  /** Résultats imposés à `searchWines` (tests) ; null = similarité trigramme calculée. */
  searchResults: WineSearchHit[] | null = null;

  /** Stockage en mémoire pré-rempli du référentiel de départ (`referentiel.data.ts`). */
  static withReferentiel(): MemoryMarketStore {
    const store = new MemoryMarketStore();
    store.loadReferentiel();
    return store;
  }

  /** Charge appellations, producteurs et cuvées du référentiel (idempotent, aucun prix). */
  loadReferentiel(): void {
    const appellationBySlug = new Map(this.appellations.map((a) => [a.slug ?? slugify(a.name), a]));
    for (const row of REFERENTIEL_APPELLATIONS) {
      const slug = slugify(row.name);
      if (appellationBySlug.has(slug)) continue;
      const appellation: MemoryAppellation = { id: randomUUID(), name: row.name, slug, region: row.region, country: row.country, designation: row.designation };
      this.appellations.push(appellation);
      appellationBySlug.set(slug, appellation);
    }
    const producerBySlug = new Map(this.producers.map((p) => [p.slug, p]));
    for (const row of REFERENTIEL_PRODUCERS) {
      const slug = slugify(row.name);
      if (producerBySlug.has(slug)) continue;
      const producer: MemoryProducer = { id: randomUUID(), name: row.name, slug, wikidataId: null, kind: row.kind, region: row.region, country: row.country, website: null };
      this.producers.push(producer);
      producerBySlug.set(slug, producer);
    }
    const wineSlugs = new Set(this.wines.map((w) => w.slug));
    for (const row of REFERENTIEL_WINES) {
      const slug = slugify(row.name);
      const producer = producerBySlug.get(slugify(row.producer));
      if (!producer || wineSlugs.has(slug)) continue;
      wineSlugs.add(slug);
      this.wines.push({
        wineId: randomUUID(),
        name: row.name,
        slug,
        producerId: producer.id,
        producerName: producer.name,
        lwin7: null,
        classification: row.classification,
        aliases: [...row.aliases],
        barcodes: [],
        agingMention: row.agingMention,
        vintages: [],
        appellationId: row.appellation ? (appellationBySlug.get(slugify(row.appellation))?.id ?? null) : null,
        wineType: row.wineType,
        region: row.region,
        country: row.country,
        isTracked: true,
        metadata: { aliases: [...row.aliases], agingMention: row.agingMention, source: 'seed-referentiel' },
      });
    }
  }

  /** Ajoute un vin (et ses millésimes) au référentiel (tests). */
  addWine(input: { name: string; producer: string; vintages?: string[]; lwin7?: string; aliases?: string[]; tracked?: boolean; barcodes?: string[] }): MemoryWine {
    let producer = this.producers.find((p) => matchKey(p.name) === matchKey(input.producer));
    if (!producer) {
      producer = { id: randomUUID(), name: input.producer, slug: matchKey(input.producer).replace(/ /g, '-'), wikidataId: null };
      this.producers.push(producer);
    }
    const entry: MemoryWine = {
      wineId: randomUUID(),
      name: input.name,
      slug: matchKey(input.name).replace(/ /g, '-'),
      producerId: producer.id,
      producerName: producer.name,
      lwin7: input.lwin7 ?? null,
      classification: null,
      aliases: input.aliases ?? [],
      barcodes: input.barcodes ?? [],
      vintages: (input.vintages ?? []).map((vintage) => ({ id: randomUUID(), vintage, lwin11: null })),
      isTracked: input.tracked ?? true,
    };
    this.wines.push(entry);
    return entry;
  }

  // ── Sources & journal ─────────────────────────────────────────────────────

  async listSources(): Promise<SourceRow[]> {
    return this.sources.map((s) => ({ ...s }));
  }
  async failStaleRuns(startedBeforeIso: string): Promise<number> {
    let count = 0;
    for (const run of this.runs) {
      if (run.status === 'en_cours' && run.startedAt < startedBeforeIso) {
        run.status = 'echec';
        run.finishedAt = new Date().toISOString();
        run.error = 'Interrompue (délai de la fonction dépassé)';
        count += 1;
      }
    }
    return count;
  }
  async hasRunningRun(sourceId: string, startedAfterIso: string): Promise<boolean> {
    return this.runs.some((r) => r.sourceId === sourceId && r.status === 'en_cours' && r.startedAt >= startedAfterIso);
  }
  async startRun(sourceId: string, triggeredBy: string): Promise<{ id: string; startedAt: string }> {
    const run: MemoryRun = { id: randomUUID(), sourceId, triggeredBy, startedAt: new Date().toISOString(), finishedAt: null, status: 'en_cours' };
    this.runs.push(run);
    // Journal borné : seules les 1000 dernières synchronisations sont gardées.
    if (this.runs.length > 1000) this.runs.splice(0, this.runs.length - 1000);
    return { id: run.id, startedAt: run.startedAt };
  }
  async finishRun(runId: string, finish: RunFinish): Promise<{ finishedAt: string }> {
    const finishedAt = new Date().toISOString();
    const run = this.runs.find((r) => r.id === runId);
    if (run) Object.assign(run, finish, { finishedAt });
    return { finishedAt };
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
    // Observations actives seulement : une observation sortie du jeu ne compte plus (#252).
    if (source) source.observationsCount = this.observations.filter((o) => o.source_id === sourceId && !o.excluded).length;
  }

  // ── Change ───────────────────────────────────────────────────────────────

  async findFxRate(currency: string, day: string, maxAgeDays: number): Promise<{ date: string; rate: number } | null> {
    const oldest = new Date(Date.parse(`${day}T00:00:00Z`) - maxAgeDays * 86_400_000).toISOString().slice(0, 10);
    const hit = this.fx
      .filter((r) => r.currency === currency && r.date <= day && r.date >= oldest)
      .sort((a, b) => b.date.localeCompare(a.date))[0];
    return hit ? { date: hit.date, rate: hit.ratePerEur } : null;
  }
  async loadFxRates(currency: string, fromDay: string, toDay: string): Promise<FxRateRecord[]> {
    return this.fx
      .filter((r) => r.currency === currency && r.date >= fromDay && r.date <= toDay)
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((r) => ({ ...r }));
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

  // ── Référentiel ──────────────────────────────────────────────────────────

  async loadProducers(): Promise<ProducerRow[]> {
    return this.producers.map(({ id, name, slug, wikidataId }) => ({ id, name, slug, wikidataId }));
  }
  async insertProducers(rows: NewProducer[]): Promise<ProducerRow[]> {
    const out: ProducerRow[] = [];
    for (const row of rows) {
      if (this.producers.some((p) => p.slug === row.slug)) continue;
      // Identifiant Wikidata unique, comme la contrainte SQL.
      const wikidataId = row.wikidataId && !this.producers.some((p) => p.wikidataId === row.wikidataId) ? row.wikidataId : null;
      const producer: MemoryProducer = {
        id: randomUUID(),
        name: row.name,
        slug: row.slug,
        wikidataId,
        kind: row.kind,
        region: row.region,
        country: row.country,
        website: row.website ?? null,
      };
      this.producers.push(producer);
      out.push({ id: producer.id, name: producer.name, slug: producer.slug, wikidataId: producer.wikidataId });
    }
    return out;
  }
  async updateProducer(id: string, patch: { wikidataId?: string; website?: string }): Promise<void> {
    const producer = this.producers.find((p) => p.id === id);
    if (!producer) return;
    if (patch.wikidataId && !this.producers.some((p) => p.wikidataId === patch.wikidataId)) producer.wikidataId = patch.wikidataId;
    if (patch.website) producer.website = patch.website;
  }
  async loadAppellations(): Promise<AppellationRow[]> {
    return this.appellations.map(({ id, name, region }) => ({ id, name, region }));
  }
  async insertAppellations(rows: NewAppellation[]): Promise<AppellationRow[]> {
    const out: AppellationRow[] = [];
    for (const row of rows) {
      if (this.appellations.some((a) => (a.slug ?? slugify(a.name)) === row.slug || a.name === row.name)) continue;
      const appellation: MemoryAppellation = { id: randomUUID(), name: row.name, slug: row.slug, region: row.region, country: row.country, designation: row.designation };
      this.appellations.push(appellation);
      out.push({ id: appellation.id, name: appellation.name, region: appellation.region });
    }
    return out;
  }
  async loadWineIndex(): Promise<WineIndexEntry[]> {
    return this.wines.map((w) => ({
      wineId: w.wineId,
      name: w.name,
      slug: w.slug,
      producerId: w.producerId,
      producerName: w.producerName,
      lwin7: w.lwin7,
      classification: w.classification,
      aliases: [...w.aliases],
      barcodes: [...(w.barcodes ?? [])],
      vintages: w.vintages.map((v) => ({ id: v.id, vintage: v.vintage, lwin11: v.lwin11 })),
    }));
  }
  async insertWines(rows: NewWine[]): Promise<{ id: string; slug: string }[]> {
    const out: { id: string; slug: string }[] = [];
    for (const row of rows) {
      if (this.wines.some((w) => w.slug === row.slug)) continue;
      if (row.lwin7 && this.wines.some((w) => w.lwin7 === row.lwin7)) continue;
      const producer = this.producers.find((p) => p.id === row.producerId);
      const metadata = row.metadata ?? {};
      const entry: MemoryWine = {
        wineId: randomUUID(),
        name: row.name,
        slug: row.slug,
        producerId: row.producerId,
        producerName: producer?.name ?? '',
        lwin7: row.lwin7,
        classification: row.classification,
        aliases: Array.isArray(metadata.aliases) ? metadata.aliases.filter((a): a is string => typeof a === 'string') : [],
        barcodes: Array.isArray(metadata.barcodes) ? metadata.barcodes.filter((b): b is string => typeof b === 'string') : [],
        vintages: [],
        appellationId: row.appellationId,
        wineType: row.wineType,
        region: row.region,
        country: row.country,
        isTracked: true,
        metadata: { ...metadata },
      };
      this.wines.push(entry);
      out.push({ id: entry.wineId, slug: entry.slug });
    }
    return out;
  }
  async updateWine(id: string, patch: { lwin7?: string; classification?: string; appellationId?: string; barcodes?: string[] }): Promise<void> {
    const wine = this.wines.find((w) => w.wineId === id);
    if (!wine) return;
    if (patch.lwin7 && !this.wines.some((w) => w.lwin7 === patch.lwin7 && w.wineId !== id)) wine.lwin7 = patch.lwin7;
    if (patch.classification) wine.classification = patch.classification;
    if (patch.appellationId) wine.appellationId = patch.appellationId;
    if (patch.barcodes) {
      wine.barcodes = [...new Set(patch.barcodes)];
      wine.metadata = { ...(wine.metadata ?? {}), barcodes: wine.barcodes };
    }
  }
  async ensureVintage(wineId: string, vintage: string, lwin11?: string | null): Promise<string> {
    const wine = this.wines.find((w) => w.wineId === wineId);
    if (!wine) throw new Error('vin inconnu');
    const existing = wine.vintages.find((v) => v.vintage === vintage);
    if (existing) return existing.id;
    const lwinTaken = lwin11 ? this.wines.some((w) => w.vintages.some((v) => v.lwin11 === lwin11)) : true;
    const created: MemoryVintage = { id: randomUUID(), vintage, lwin11: lwinTaken ? null : (lwin11 ?? null) };
    wine.vintages.push(created);
    return created.id;
  }
  async ensureVintages(pairs: readonly VintagePair[]): Promise<Map<string, string>> {
    const ids = new Map<string, string>();
    for (const pair of pairs) {
      const key = vintageKey(pair.wineId, pair.vintage);
      if (!ids.has(key)) ids.set(key, await this.ensureVintage(pair.wineId, pair.vintage));
    }
    return ids;
  }
  /** Équivalent de `search_wines` : similarité trigramme ≥ 0,3 ou inclusion du libellé. */
  async searchWines(query: string, limit: number): Promise<WineSearchHit[]> {
    if (this.searchResults) return this.searchResults;
    const wanted = normalizeWineName(query);
    if (!wanted) return [];
    const hits: (WineSearchHit & { name: string })[] = [];
    for (const wine of this.wines) {
      const name = normalizeWineName(wine.name);
      const similarity = trigramSimilarity(name, wanted);
      if (similarity >= TRGM_THRESHOLD || name.includes(wanted)) {
        hits.push({ wineId: wine.wineId, wineName: wine.name, producerName: wine.producerName, similarity: round(similarity, 6), name: wine.name });
      }
    }
    return hits
      .sort((a, b) => b.similarity - a.similarity || a.name.localeCompare(b.name))
      .slice(0, Math.min(Math.max(limit, 1), 100))
      .map(({ wineId, wineName, producerName, similarity }) => ({ wineId, wineName, producerName, similarity }));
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

  // ── Observations & synthèses ─────────────────────────────────────────────

  async observationFingerprints(sourceId: string, keys?: readonly string[]): Promise<Map<string, string | null>> {
    const wanted = keys ? new Set(keys) : null;
    const found = new Map<string, string | null>();
    for (const o of this.observations) {
      if (wanted ? !wanted.has(o.dedup_key) : o.source_id !== sourceId) continue;
      found.set(o.dedup_key, typeof o.raw.empreinte === 'string' ? o.raw.empreinte : null);
    }
    return found;
  }
  async upsertObservations(rows: ObservationInsert[]): Promise<void> {
    const byKey = new Map(this.observations.map((o, index) => [o.dedup_key, index]));
    for (const row of rows) {
      const index = byKey.get(row.dedup_key);
      const stored: MemoryObservation = {
        ...row,
        id: index !== undefined ? this.observations[index].id : randomUUID(),
        // Comme `on conflict (dedup_key) do update` : l'exclusion n'est pas une colonne réécrite.
        excluded: index !== undefined ? this.observations[index].excluded : false,
        exclusion_reason: index !== undefined ? (this.observations[index].exclusion_reason ?? null) : null,
        ingested_at: new Date().toISOString(),
      };
      if (index !== undefined) this.observations[index] = stored;
      else {
        byKey.set(row.dedup_key, this.observations.length);
        this.observations.push(stored);
      }
    }
    if (this.observations.length > MAX_OBSERVATIONS) this.observations.splice(0, this.observations.length - MAX_OBSERVATIONS);
  }
  async reconcileDataset(sourceId: string, snapshot: DatasetSnapshot): Promise<DatasetWithdrawalReport> {
    const own = this.observations.filter((o) => o.source_id === sourceId);
    const plan = planDatasetWithdrawal(
      own.map((o) => ({ id: o.id, externalRef: o.external_ref, wineVintageId: o.wine_vintage_id, excluded: o.excluded, exclusionReason: o.exclusion_reason ?? null })),
      snapshot,
    );
    const exclude = new Set(plan.exclude.map((row) => row.id));
    const restore = new Set(plan.restore.map((row) => row.id));
    for (const o of own) {
      if (exclude.has(o.id)) Object.assign(o, { excluded: true, exclusion_reason: plan.reason });
      else if (restore.has(o.id)) Object.assign(o, { excluded: false, exclusion_reason: null });
    }
    // Historique des cotes : aucune copie des ventes sorties du jeu (comme `SupabaseMarketStore`).
    const withdrawn = new Set(plan.withdrawn.map((row) => row.id));
    const purged = new Set(this.valuations.filter((v) => valuationCitesWithdrawn(v.comparables, withdrawn)));
    if (purged.size) this.valuations = this.valuations.filter((v) => !purged.has(v));
    return withdrawalReport(plan, { purged: purged.size, vintageIds: [...purged].map((v) => v.wine_vintage_id) });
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
        saleName: o.sale_name,
        country: o.country,
        currency: o.currency,
        url: o.url,
        includesVat: o.includes_vat,
        taxCountry: o.tax_country ?? null,
        priceTaxBasis: o.price_tax_basis ?? null,
        includesExcise: o.includes_excise ?? null,
      }));
  }
  async vintagesWithObservationsSince(sourceId: string, sinceIso: string | null): Promise<string[]> {
    return [...new Set(this.observations.filter((o) => o.source_id === sourceId && (!sinceIso || o.ingested_at >= sinceIso)).map((o) => o.wine_vintage_id))];
  }
  async staleSummaryVintages(computedBeforeIso: string, limit: number): Promise<string[]> {
    return [...this.summaries.values()]
      .filter((s) => s.computed_at < computedBeforeIso)
      .sort((a, b) => a.computed_at.localeCompare(b.computed_at))
      .slice(0, limit)
      .map((s) => s.wine_vintage_id);
  }
  async vintagesNeedingSummary(vintageIds: readonly string[], computedBeforeIso: string): Promise<string[]> {
    const before = Date.parse(computedBeforeIso);
    return [...new Set(vintageIds)].filter((id) => {
      const summary = this.summaries.get(id);
      return !summary || Date.parse(summary.computed_at) < before;
    });
  }
  async upsertSummaries(rows: SummaryRow[]): Promise<void> {
    for (const row of rows) this.summaries.set(row.wine_vintage_id, row);
  }
  async insertValuations(rows: ValuationRow[]): Promise<void> {
    for (const row of rows) {
      if (!this.valuations.some((v) => v.wine_vintage_id === row.wine_vintage_id && v.evidence_hash === row.evidence_hash)) this.valuations.push(row);
    }
  }

  /** Région du vin d'un millésime (indices régionaux). */
  regionOfVintage(wineVintageId: string): WineRegionCode | null {
    for (const wine of this.wines) {
      if (wine.vintages.some((v) => v.id === wineVintageId)) return (wine.region as WineRegionCode | undefined) ?? 'Autre';
    }
    return null;
  }

  /**
   * Équivalent TypeScript de `refresh_market_indices()` : moyenne des
   * estimations médianes des synthèses éligibles fondées sur des ventes
   * conclues (PB-ALL, une série par région, PB-ES), base 100 au premier point.
   * Un indice n'est publié qu'à partir de `MIN_INDEX_CONSTITUENTS` vins cotés
   * (#197, #252) ; le recalcul repart des cotes courantes : un indice qui
   * n'atteint plus le seuil perd toute sa série (plus de « 100 pts » figé sur
   * des cotes retirées).
   */
  async refreshIndices(at: Date = new Date()): Promise<number> {
    this.indexRefreshes += 1;
    const day = at.toISOString().slice(0, 10);
    const levels = new Map<string, { sum: number; count: number }>();
    const add = (code: string, value: number) => {
      const level = levels.get(code) ?? { sum: 0, count: 0 };
      level.sum += value;
      level.count += 1;
      levels.set(code, level);
    };
    for (const summary of this.summaries.values()) {
      if (!summaryIsEligible(summary) || summary.basis !== 'ventes-comparables' || summary.estimate_mid === null) continue;
      add('PB-ALL', summary.estimate_mid);
      const region = this.regionOfVintage(summary.wine_vintage_id);
      if (region) add(`PB-${region.toUpperCase()}`, summary.estimate_mid);
      if (region && REGION_INFO[region].country === 'ES') add('PB-ES', summary.estimate_mid);
    }
    const published = new Set<string>();
    for (const [indexCode, { sum, count }] of levels) {
      if (count < MIN_INDEX_CONSTITUENTS) continue;
      const rawLevel = sum / count;
      const base = this.indexPoints.filter((p) => p.indexCode === indexCode).sort((a, b) => a.pointDate.localeCompare(b.pointDate))[0]?.rawLevel ?? rawLevel;
      const point: MemoryIndexPoint = {
        indexCode,
        pointDate: day,
        value: base ? round((rawLevel / base) * 100, 4) : 100,
        rawLevel: round(rawLevel, 2),
        constituents: count,
      };
      const existing = this.indexPoints.findIndex((p) => p.indexCode === indexCode && p.pointDate === day);
      if (existing >= 0) this.indexPoints[existing] = point;
      else this.indexPoints.push(point);
      published.add(indexCode);
    }
    // Indices sous le seuil : série supprimée, comme le `delete` de la fonction SQL.
    this.indexPoints = this.indexPoints.filter((p) => published.has(p.indexCode));
    return published.size;
  }
}
