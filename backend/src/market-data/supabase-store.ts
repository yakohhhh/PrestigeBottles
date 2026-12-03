import type { SupabaseClient } from '@supabase/supabase-js';
import { assertDb, supabaseAdmin } from '../database/supabase-admin';
import { AGING_MENTIONS } from './aging-mention';
import type { ObservationKind, SyncStatus } from './contract';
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
import {
  planDatasetWithdrawal,
  valuationCitesWithdrawn,
  withdrawalReport,
  type DatasetSnapshot,
  type DatasetWithdrawalReport,
  type StoredObservationRef,
  type ValuationPurge,
} from './dataset-withdrawal';
import type { FxRateRecord, TrackedWine, WineRegionCode } from './types';

/** PostgREST plafonne les réponses (1000 lignes par défaut) : lecture par pages. */
const PAGE = 1000;
/** Taille des lots d'écriture et des filtres `in (...)` (longueur d'URL). */
const WRITE_BATCH = 500;
const IN_BATCH = 150;

type Row = Record<string, unknown>;
type Result<T> = { data: T; error: { message: string; code?: string } | null };

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

function num(value: unknown): number {
  return typeof value === 'number' ? value : Number(value);
}

function numOrNull(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function str(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

/** Lit toutes les pages d'une requête construite par `build(from, to)`. */
async function readAll(build: (from: number, to: number) => PromiseLike<Result<Row[] | null>>, context: string): Promise<Row[]> {
  const rows: Row[] = [];
  for (let from = 0; ; from += PAGE) {
    const page = assertDb(await build(from, from + PAGE - 1), context) ?? [];
    rows.push(...page);
    if (page.length < PAGE) return rows;
  }
}

/** Accès Supabase (clé secrète, contourne la RLS) : écriture des données de marché. */
export class SupabaseMarketStore extends MarketStore {
  constructor(private readonly clientFactory: () => SupabaseClient = supabaseAdmin) {
    super();
  }

  private get db(): SupabaseClient {
    return this.clientFactory();
  }

  // ── Sources & journal ─────────────────────────────────────────────────────

  async listSources(): Promise<SourceRow[]> {
    const rows = assertDb(await this.db.from('market_sources').select('*').order('id'), 'market_sources') ?? [];
    return (rows as Row[]).map((row) => ({
      id: String(row.id),
      name: String(row.name),
      kind: String(row.kind),
      access: String(row.access),
      homepage: str(row.homepage),
      requiredEnv: (row.required_env as string[] | null) ?? [],
      produces: (row.produces as ObservationKind[] | null) ?? [],
      licenseNote: String(row.license_note ?? ''),
      enabled: Boolean(row.enabled),
      syncIntervalMinutes: num(row.sync_interval_minutes),
      lastSyncAt: str(row.last_sync_at),
      lastStatus: (row.last_status as SyncStatus | null) ?? null,
      lastError: str(row.last_error),
      observationsCount: num(row.observations_count ?? 0),
    }));
  }

  async failStaleRuns(startedBeforeIso: string): Promise<number> {
    const rows = assertDb(
      await this.db
        .from('sync_runs')
        .update({ status: 'echec', finished_at: new Date().toISOString(), error: 'Interrompue (délai de la fonction dépassé)' })
        .eq('status', 'en_cours')
        .lt('started_at', startedBeforeIso)
        .select('id'),
      'sync_runs (interrompues)',
    );
    return rows?.length ?? 0;
  }

  async hasRunningRun(sourceId: string, startedAfterIso: string): Promise<boolean> {
    const rows = assertDb(
      await this.db
        .from('sync_runs')
        .select('id')
        .eq('source_id', sourceId)
        .eq('status', 'en_cours')
        .gte('started_at', startedAfterIso)
        .limit(1),
      'sync_runs (en cours)',
    );
    return (rows?.length ?? 0) > 0;
  }

  async startRun(sourceId: string, triggeredBy: 'cron' | 'admin' | 'import' | 'webhook'): Promise<{ id: string; startedAt: string }> {
    const row = assertDb(
      await this.db
        .from('sync_runs')
        .insert({ source_id: sourceId, triggered_by: triggeredBy, status: 'en_cours' })
        .select('id, started_at')
        .single(),
      'sync_runs (début)',
    ) as Row;
    return { id: String(row.id), startedAt: String(row.started_at) };
  }

  async finishRun(runId: string, finish: RunFinish): Promise<{ finishedAt: string }> {
    const finishedAt = new Date().toISOString();
    const update: Row = {
      status: finish.status,
      finished_at: finishedAt,
      items_fetched: finish.itemsFetched,
      items_inserted: finish.itemsInserted,
      items_updated: finish.itemsUpdated,
      items_rejected: finish.itemsRejected,
      rejection_reasons: finish.rejectionReasons,
      error: finish.error,
      steps: finish.steps ?? [],
    };
    let result = await this.db.from('sync_runs').update(update).eq('id', runId);
    // Base antérieure à 20261019000300_journal_pipeline.sql (colonne `steps`
    // absente, PGRST204) : le passage est clos sans journal par étape.
    if (result.error && (result.error.code === 'PGRST204' || /\bsteps\b/.test(result.error.message))) {
      const withoutSteps: Row = { ...update };
      delete withoutSteps.steps;
      result = await this.db.from('sync_runs').update(withoutSteps).eq('id', runId);
    }
    assertDb(result, 'sync_runs (fin)');
    return { finishedAt };
  }

  async updateSource(sourceId: string, patch: { lastSyncAt?: string; lastStatus: SyncStatus; lastError: string | null }): Promise<void> {
    const update: Row = { last_status: patch.lastStatus, last_error: patch.lastError };
    if (patch.lastSyncAt) update.last_sync_at = patch.lastSyncAt;
    assertDb(await this.db.from('market_sources').update(update).eq('id', sourceId), 'market_sources (statut)');
  }

  async refreshObservationCount(sourceId: string): Promise<void> {
    const { count, error } = await this.db
      .from('market_observations')
      .select('id', { count: 'exact', head: true })
      .eq('source_id', sourceId)
      // Observations actives seulement : une observation sortie du jeu ne compte plus (#252).
      .eq('excluded', false);
    assertDb({ data: null, error }, 'market_observations (comptage)');
    assertDb(
      await this.db.from('market_sources').update({ observations_count: count ?? 0 }).eq('id', sourceId),
      'market_sources (compteur)',
    );
  }

  // ── Change ───────────────────────────────────────────────────────────────

  async findFxRate(currency: string, day: string, maxAgeDays: number): Promise<{ date: string; rate: number } | null> {
    const oldest = new Date(Date.parse(`${day}T00:00:00Z`) - maxAgeDays * 86_400_000).toISOString().slice(0, 10);
    const rows = assertDb(
      await this.db
        .from('fx_rates')
        .select('rate_date, rate_per_eur')
        .eq('currency', currency)
        .lte('rate_date', day)
        .gte('rate_date', oldest)
        .order('rate_date', { ascending: false })
        .limit(1),
      'fx_rates',
    ) as Row[] | null;
    const row = rows?.[0];
    return row ? { date: String(row.rate_date), rate: num(row.rate_per_eur) } : null;
  }

  async loadFxRates(currency: string, fromDay: string, toDay: string): Promise<FxRateRecord[]> {
    const rows = await readAll(
      (from, to) =>
        this.db
          .from('fx_rates')
          .select('currency, rate_date, rate_per_eur, source')
          .eq('currency', currency)
          .gte('rate_date', fromDay)
          .lte('rate_date', toDay)
          .order('rate_date')
          .range(from, to),
      'fx_rates (période)',
    );
    return rows.map((row) => ({ currency: String(row.currency).trim(), date: String(row.rate_date), ratePerEur: num(row.rate_per_eur), source: String(row.source ?? '') }));
  }

  async upsertFxRates(rates: FxRateRecord[]): Promise<number> {
    for (const batch of chunk(rates, WRITE_BATCH)) {
      assertDb(
        await this.db.from('fx_rates').upsert(
          batch.map((rate) => ({ currency: rate.currency, rate_date: rate.date, rate_per_eur: rate.ratePerEur, source: rate.source })),
          { onConflict: 'currency,rate_date' },
        ),
        'fx_rates (écriture)',
      );
    }
    return rates.length;
  }

  async latestFxRates(): Promise<Record<string, number>> {
    const rows = assertDb(
      await this.db.from('fx_rates').select('currency, rate_per_eur, rate_date').order('rate_date', { ascending: false }).limit(300),
      'fx_rates (derniers)',
    ) as Row[] | null;
    const latest: Record<string, number> = { EUR: 1 };
    for (const row of rows ?? []) {
      const currency = String(row.currency).trim();
      if (!(currency in latest)) latest[currency] = num(row.rate_per_eur);
    }
    return latest;
  }

  // ── Référentiel ──────────────────────────────────────────────────────────

  async loadProducers(): Promise<ProducerRow[]> {
    const rows = await readAll(
      (from, to) => this.db.from('producers').select('id, name, slug, wikidata_id').order('id').range(from, to),
      'producers',
    );
    return rows.map((row) => ({ id: String(row.id), name: String(row.name), slug: String(row.slug), wikidataId: str(row.wikidata_id) }));
  }

  async insertProducers(rows: NewProducer[]): Promise<ProducerRow[]> {
    const out: ProducerRow[] = [];
    for (const batch of chunk(rows, WRITE_BATCH)) {
      const inserted = assertDb(
        await this.db
          .from('producers')
          .upsert(
            batch.map((p) => ({
              name: p.name,
              slug: p.slug,
              kind: p.kind,
              region: p.region,
              country: p.country,
              wikidata_id: p.wikidataId ?? null,
              website: p.website ?? null,
            })),
            { onConflict: 'slug', ignoreDuplicates: true },
          )
          .select('id, name, slug, wikidata_id'),
        'producers (création)',
      ) as Row[] | null;
      for (const row of inserted ?? []) {
        out.push({ id: String(row.id), name: String(row.name), slug: String(row.slug), wikidataId: str(row.wikidata_id) });
      }
    }
    return out;
  }

  async updateProducer(id: string, patch: { wikidataId?: string; website?: string }): Promise<void> {
    const update: Row = {};
    if (patch.wikidataId) update.wikidata_id = patch.wikidataId;
    if (patch.website) update.website = patch.website;
    if (Object.keys(update).length === 0) return;
    const result = await this.db.from('producers').update(update).eq('id', id);
    // Identifiant Wikidata déjà porté par un autre producteur : on n'écrase rien.
    if (result.error?.code === '23505') return;
    assertDb(result, 'producers (mise à jour)');
  }

  async loadAppellations(): Promise<AppellationRow[]> {
    const rows = await readAll((from, to) => this.db.from('appellations').select('id, name, region').order('id').range(from, to), 'appellations');
    return rows.map((row) => ({ id: String(row.id), name: String(row.name), region: (str(row.region) as WineRegionCode | null) ?? undefined }));
  }

  async insertAppellations(rows: NewAppellation[]): Promise<AppellationRow[]> {
    const out: AppellationRow[] = [];
    for (const batch of chunk(rows, WRITE_BATCH)) {
      const inserted = assertDb(
        await this.db.from('appellations').upsert(batch, { onConflict: 'slug', ignoreDuplicates: true }).select('id, name'),
        'appellations (création)',
      ) as Row[] | null;
      for (const row of inserted ?? []) out.push({ id: String(row.id), name: String(row.name) });
    }
    return out;
  }

  async loadWineIndex(): Promise<WineIndexEntry[]> {
    const wines = await readAll(
      (from, to) =>
        this.db
          .from('wines')
          .select('id, name, slug, lwin7, classification, metadata, producer_id, producers(name)')
          .order('id')
          .range(from, to),
      'wines (index)',
    );
    const vintages = await readAll(
      (from, to) => this.db.from('wine_vintages').select('id, wine_id, vintage, lwin11').order('id').range(from, to),
      'wine_vintages (index)',
    );
    const byWine = new Map<string, WineIndexEntry['vintages']>();
    for (const row of vintages) {
      const list = byWine.get(String(row.wine_id)) ?? [];
      list.push({ id: String(row.id), vintage: String(row.vintage), lwin11: str(row.lwin11) });
      byWine.set(String(row.wine_id), list);
    }
    return wines.map((row) => {
      const producer = row.producers as { name?: string } | { name?: string }[] | null;
      const producerName = Array.isArray(producer) ? producer[0]?.name : producer?.name;
      const metadata = (row.metadata as { aliases?: unknown; barcodes?: unknown; agingMention?: unknown } | null) ?? {};
      return {
        wineId: String(row.id),
        name: String(row.name),
        slug: String(row.slug),
        producerId: String(row.producer_id),
        producerName: producerName ?? '',
        lwin7: str(row.lwin7),
        classification: str(row.classification),
        aliases: Array.isArray(metadata.aliases) ? metadata.aliases.filter((a): a is string => typeof a === 'string') : [],
        barcodes: Array.isArray(metadata.barcodes) ? metadata.barcodes.filter((b): b is string => typeof b === 'string') : [],
        agingMention: AGING_MENTIONS.find((mention) => mention === metadata.agingMention),
        vintages: byWine.get(String(row.id)) ?? [],
      };
    });
  }

  async insertWines(rows: NewWine[]): Promise<{ id: string; slug: string }[]> {
    const out: { id: string; slug: string }[] = [];
    for (const batch of chunk(rows, WRITE_BATCH)) {
      const inserted = assertDb(
        await this.db
          .from('wines')
          .upsert(
            batch.map((w) => ({
              producer_id: w.producerId,
              appellation_id: w.appellationId,
              name: w.name,
              slug: w.slug,
              lwin7: w.lwin7,
              wine_type: w.wineType,
              region: w.region,
              country: w.country,
              classification: w.classification,
              metadata: w.metadata,
            })),
            { onConflict: 'slug', ignoreDuplicates: true },
          )
          .select('id, slug'),
        'wines (création)',
      ) as Row[] | null;
      for (const row of inserted ?? []) out.push({ id: String(row.id), slug: String(row.slug) });
    }
    return out;
  }

  async updateWine(id: string, patch: { lwin7?: string; classification?: string; appellationId?: string; barcodes?: string[] }): Promise<void> {
    const update: Row = {};
    if (patch.lwin7) update.lwin7 = patch.lwin7;
    if (patch.classification) update.classification = patch.classification;
    if (patch.appellationId) update.appellation_id = patch.appellationId;
    if (patch.barcodes) {
      // `metadata` est un objet jsonb : relu puis complété (alias et autres clés conservés).
      const current = assertDb(await this.db.from('wines').select('metadata').eq('id', id).maybeSingle(), 'wines (métadonnées)') as Row | null;
      const metadata = (current?.metadata as Row | null) ?? {};
      update.metadata = { ...metadata, barcodes: [...new Set(patch.barcodes)] };
    }
    if (Object.keys(update).length === 0) return;
    const result = await this.db.from('wines').update(update).eq('id', id);
    if (result.error?.code === '23505') return; // LWIN déjà attribué à une autre fiche.
    assertDb(result, 'wines (mise à jour)');
  }

  async ensureVintage(wineId: string, vintage: string, lwin11?: string | null): Promise<string> {
    const find = async () =>
      (assertDb(
        await this.db.from('wine_vintages').select('id').eq('wine_id', wineId).eq('vintage', vintage).limit(1),
        'wine_vintages (lecture)',
      ) as Row[] | null)?.[0];
    const existing = await find();
    if (existing) return String(existing.id);
    const insert = await this.db
      .from('wine_vintages')
      .insert({ wine_id: wineId, vintage, lwin11: lwin11 ?? null })
      .select('id')
      .single();
    if (insert.error?.code === '23505') {
      // Course avec une autre synchronisation, ou LWIN-11 déjà pris : on relit / on réessaie sans LWIN.
      const again = await find();
      if (again) return String(again.id);
      const retry = assertDb(
        await this.db.from('wine_vintages').insert({ wine_id: wineId, vintage }).select('id').single(),
        'wine_vintages (création)',
      ) as Row;
      return String(retry.id);
    }
    return String((assertDb(insert, 'wine_vintages (création)') as Row).id);
  }

  async ensureVintages(pairs: readonly VintagePair[]): Promise<Map<string, string>> {
    const ids = new Map<string, string>();
    const unique = [...new Map(pairs.map((pair) => [vintageKey(pair.wineId, pair.vintage), pair])).values()];
    for (const batch of chunk(unique, WRITE_BATCH)) {
      // Sans LWIN-11 (comme `ensureVintage` appelé sans LWIN) ; un couple déjà en base n'est ni réécrit ni rendu.
      const inserted = assertDb(
        await this.db
          .from('wine_vintages')
          .upsert(
            batch.map((pair) => ({ wine_id: pair.wineId, vintage: pair.vintage })),
            { onConflict: 'wine_id,vintage', ignoreDuplicates: true },
          )
          .select('id, wine_id, vintage'),
        'wine_vintages (création par lots)',
      ) as Row[] | null;
      for (const row of inserted ?? []) ids.set(vintageKey(String(row.wine_id), String(row.vintage)), String(row.id));
      // Couples déjà présents (créés par une autre synchronisation) : relus.
      const missing = batch.filter((pair) => !ids.has(vintageKey(pair.wineId, pair.vintage)));
      const wanted = new Set(missing.map((pair) => vintageKey(pair.wineId, pair.vintage)));
      const vintages = [...new Set(missing.map((pair) => pair.vintage))];
      for (const wineIds of chunk([...new Set(missing.map((pair) => pair.wineId))], IN_BATCH)) {
        const rows = await readAll(
          (from, to) =>
            this.db.from('wine_vintages').select('id, wine_id, vintage').in('wine_id', wineIds).in('vintage', vintages).order('id').range(from, to),
          'wine_vintages (lecture par lots)',
        );
        for (const row of rows) {
          const key = vintageKey(String(row.wine_id), String(row.vintage));
          if (wanted.has(key)) ids.set(key, String(row.id));
        }
      }
    }
    const absent = unique.filter((pair) => !ids.has(vintageKey(pair.wineId, pair.vintage))).length;
    if (absent) throw new Error(`Erreur base de données (wine_vintages : ${absent} millésime(s) ni créé(s) ni relu(s))`);
    return ids;
  }

  async searchWines(query: string, limit: number): Promise<WineSearchHit[]> {
    const rows = assertDb(await this.db.rpc('search_wines', { query, max_results: limit }), 'search_wines') as Row[] | null;
    return (rows ?? []).map((row) => ({
      wineId: String(row.wine_id),
      wineName: String(row.wine_name),
      producerName: String(row.producer_name ?? ''),
      similarity: num(row.similarity),
    }));
  }

  async updateCriticScores(updates: { wineVintageId: string; score: number; source: string }[]): Promise<number> {
    const now = new Date().toISOString();
    let updated = 0;
    for (const batch of chunk(updates, 10)) {
      const results = await Promise.all(
        batch.map((u) =>
          this.db
            .from('wine_vintages')
            .update({ critic_score: u.score, critic_score_source: u.source, critic_score_updated_at: now })
            .eq('id', u.wineVintageId),
        ),
      );
      for (const result of results) {
        assertDb(result, 'wine_vintages (notes)');
        updated += 1;
      }
    }
    return updated;
  }

  async listTrackedWines(limit: number): Promise<TrackedWine[]> {
    const rows = await readAll(
      (from, to) =>
        this.db
          .from('wine_vintages')
          .select('id, vintage, lwin11, wines!inner(id, name, lwin7, is_tracked, producers(name))')
          .eq('wines.is_tracked', true)
          .order('id')
          .range(from, Math.min(to, limit - 1)),
      'wine_vintages (suivis)',
    );
    return rows.slice(0, limit).map((row) => {
      const wine = (Array.isArray(row.wines) ? row.wines[0] : row.wines) as Row;
      const producer = (Array.isArray(wine.producers) ? wine.producers[0] : wine.producers) as Row | null;
      return {
        wineVintageId: String(row.id),
        wineId: String(wine.id),
        wineName: String(wine.name),
        producerName: String(producer?.name ?? ''),
        vintage: String(row.vintage),
        lwin7: str(wine.lwin7),
        lwin11: str(row.lwin11),
      };
    });
  }

  // ── Observations & synthèses ─────────────────────────────────────────────

  async observationFingerprints(sourceId: string, keys?: readonly string[]): Promise<Map<string, string | null>> {
    const found = new Map<string, string | null>();
    const columns = 'dedup_key, empreinte:raw->>empreinte';
    if (!keys) {
      const rows = await readAll(
        (from, to) => this.db.from('market_observations').select(columns).eq('source_id', sourceId).order('id').range(from, to),
        'market_observations (empreintes de la source)',
      );
      for (const row of rows) found.set(String(row.dedup_key), str(row.empreinte));
      return found;
    }
    // Clés longues (`source:référence`) : 80 par filtre `in (...)` (longueur d'URL).
    for (const batch of chunk([...keys], 80)) {
      const rows = assertDb(
        await this.db.from('market_observations').select(columns).in('dedup_key', batch),
        'market_observations (doublons)',
      ) as Row[] | null;
      for (const row of rows ?? []) found.set(String(row.dedup_key), str(row.empreinte));
    }
    return found;
  }

  async upsertObservations(rows: ObservationInsert[]): Promise<void> {
    for (const batch of chunk(rows, WRITE_BATCH)) {
      assertDb(await this.db.from('market_observations').upsert(batch, { onConflict: 'dedup_key' }), 'market_observations (écriture)');
    }
  }

  async reconcileDataset(sourceId: string, snapshot: DatasetSnapshot): Promise<DatasetWithdrawalReport> {
    const rows = await readAll(
      (from, to) =>
        this.db
          .from('market_observations')
          .select('id, external_ref, wine_vintage_id, excluded, exclusion_reason')
          .eq('source_id', sourceId)
          .order('id')
          .range(from, to),
      'market_observations (jeu de données)',
    );
    const plan = planDatasetWithdrawal(
      rows.map((row) => ({
        id: String(row.id),
        externalRef: str(row.external_ref),
        wineVintageId: String(row.wine_vintage_id),
        excluded: row.excluded === true,
        exclusionReason: str(row.exclusion_reason),
      })),
      snapshot,
    );
    // Filtres `source_id` et `excluded` répétés : une ligne modifiée entre la lecture et l'écriture n'est pas touchée.
    for (const batch of chunk(plan.exclude.map((row) => row.id), IN_BATCH)) {
      assertDb(
        await this.db
          .from('market_observations')
          .update({ excluded: true, exclusion_reason: plan.reason })
          .eq('source_id', sourceId)
          .eq('excluded', false)
          .in('id', batch),
        'market_observations (retrait du jeu)',
      );
    }
    for (const batch of chunk(plan.restore.map((row) => row.id), IN_BATCH)) {
      assertDb(
        await this.db
          .from('market_observations')
          .update({ excluded: false, exclusion_reason: null })
          .eq('source_id', sourceId)
          .eq('excluded', true)
          .in('id', batch),
        'market_observations (retour dans le jeu)',
      );
    }
    return withdrawalReport(plan, await this.purgeWithdrawnValuations(plan.withdrawn));
  }

  /**
   * Supprime de l'historique des cotes (`wine_valuations`, lisible sans compte)
   * les lignes dont `comparables` cite une observation sortie du jeu : la RLS
   * cache ces observations, pas leurs copies (revue de #225). Lecture limitée
   * aux millésimes de ces observations ; filtrage dans le code (pas de
   * `contains` JSON à échapper), suppression par identifiant. Idempotent :
   * rejouée à chaque synchronisation, elle reprend une suppression interrompue.
   */
  private async purgeWithdrawnValuations(withdrawn: StoredObservationRef[]): Promise<ValuationPurge> {
    if (withdrawn.length === 0) return { purged: 0, vintageIds: [] };
    const withdrawnIds = new Set(withdrawn.map((row) => row.id));
    const cited: { id: string; vintageId: string }[] = [];
    for (const batch of chunk([...new Set(withdrawn.map((row) => row.wineVintageId))], IN_BATCH)) {
      const rows = await readAll(
        (from, to) =>
          this.db
            .from('wine_valuations')
            .select('id, wine_vintage_id, comparables')
            .in('wine_vintage_id', batch)
            .order('id')
            .range(from, to),
        'wine_valuations (historique des ventes retirées)',
      );
      for (const row of rows) {
        if (valuationCitesWithdrawn(row.comparables, withdrawnIds)) cited.push({ id: String(row.id), vintageId: String(row.wine_vintage_id) });
      }
    }
    for (const batch of chunk(cited.map((row) => row.id), IN_BATCH)) {
      assertDb(await this.db.from('wine_valuations').delete().in('id', batch), 'wine_valuations (suppression des ventes retirées)');
    }
    return { purged: cited.length, vintageIds: [...new Set(cited.map((row) => row.vintageId))] };
  }

  async loadObservations(vintageIds: string[]): Promise<SummaryObservation[]> {
    const out: SummaryObservation[] = [];
    for (const batch of chunk(vintageIds, IN_BATCH)) {
      const rows = await readAll(
        (from, to) =>
          this.db
            .from('market_observations')
            .select(
              'id, wine_vintage_id, source_id, kind, price_eur, price_eur_75cl, format, observed_at, venue, sale_name, country, currency, url, provenance, external_ref, includes_buyer_premium, buyer_premium_pct, includes_vat, tax_country, price_tax_basis, includes_excise, raw',
            )
            .in('wine_vintage_id', batch)
            .eq('excluded', false)
            .order('id')
            .range(from, to),
        'market_observations (synthèse)',
      );
      for (const row of rows) {
        const raw = (row.raw as { stat?: unknown } | null) ?? {};
        out.push({
          id: String(row.id),
          wineVintageId: String(row.wine_vintage_id),
          sourceId: String(row.source_id),
          kind: row.kind as ObservationKind,
          priceEur: num(row.price_eur),
          priceEur75cl: num(row.price_eur_75cl),
          format: String(row.format),
          observedAt: String(row.observed_at),
          venue: str(row.venue),
          provenance: str(row.provenance),
          externalRef: str(row.external_ref),
          includesBuyerPremium: typeof row.includes_buyer_premium === 'boolean' ? row.includes_buyer_premium : null,
          buyerPremiumPct: numOrNull(row.buyer_premium_pct),
          stat: typeof raw.stat === 'string' ? raw.stat : null,
          saleName: str(row.sale_name),
          country: str(row.country)?.trim() ?? null,
          currency: str(row.currency)?.trim() ?? null,
          url: str(row.url),
          includesVat: typeof row.includes_vat === 'boolean' ? row.includes_vat : null,
          taxCountry: str(row.tax_country)?.trim() ?? null,
          priceTaxBasis: (str(row.price_tax_basis) as SummaryObservation['priceTaxBasis']) ?? null,
          includesExcise: typeof row.includes_excise === 'boolean' ? row.includes_excise : null,
        });
      }
    }
    return out;
  }

  async vintagesWithObservationsSince(sourceId: string, sinceIso: string | null): Promise<string[]> {
    const rows = await readAll((from, to) => {
      let query = this.db.from('market_observations').select('wine_vintage_id').eq('source_id', sourceId);
      if (sinceIso) query = query.gte('ingested_at', sinceIso);
      return query.order('id').range(from, to);
    }, 'market_observations (récentes)');
    return [...new Set(rows.map((row) => String(row.wine_vintage_id)))];
  }

  async staleSummaryVintages(computedBeforeIso: string, limit: number): Promise<string[]> {
    const rows = assertDb(
      await this.db
        .from('wine_market_summary')
        .select('wine_vintage_id')
        .lt('computed_at', computedBeforeIso)
        .order('computed_at', { ascending: true })
        .limit(limit),
      'wine_market_summary (à rafraîchir)',
    ) as Row[] | null;
    return (rows ?? []).map((row) => String(row.wine_vintage_id));
  }

  async vintagesNeedingSummary(vintageIds: readonly string[], computedBeforeIso: string): Promise<string[]> {
    const fresh = new Set<string>();
    for (const batch of chunk([...new Set(vintageIds)], IN_BATCH)) {
      // Comparaison des dates faite par la base (format `timestamptz` relu ≠ ISO du code).
      const rows = assertDb(
        await this.db.from('wine_market_summary').select('wine_vintage_id').in('wine_vintage_id', batch).gte('computed_at', computedBeforeIso),
        'wine_market_summary (synthèses récentes)',
      ) as Row[] | null;
      for (const row of rows ?? []) fresh.add(String(row.wine_vintage_id));
    }
    return [...new Set(vintageIds)].filter((id) => !fresh.has(id));
  }

  async upsertSummaries(rows: SummaryRow[]): Promise<void> {
    for (const batch of chunk(rows, WRITE_BATCH)) {
      assertDb(await this.db.from('wine_market_summary').upsert(batch, { onConflict: 'wine_vintage_id' }), 'wine_market_summary');
    }
  }

  async insertValuations(rows: ValuationRow[]): Promise<void> {
    for (const batch of chunk(rows, WRITE_BATCH)) {
      assertDb(
        await this.db.from('wine_valuations').upsert(batch, { onConflict: 'wine_vintage_id,evidence_hash', ignoreDuplicates: true }),
        'wine_valuations',
      );
    }
  }

  async refreshIndices(): Promise<number> {
    const result = assertDb(await this.db.rpc('refresh_market_indices'), 'refresh_market_indices');
    return typeof result === 'number' ? result : 0;
  }
}
