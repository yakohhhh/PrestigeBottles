import { BadRequestException, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { databaseConfigured } from '../database/supabase-admin';
import { isImportableSource, MANUAL_IMPORT_SOURCE_ID, type ImportRequest, type ImportResult, type SyncRunSummary, type SyncStatus } from './contract';
import { envInt } from './env';
import { BudgetExceededError, defaultSleep, redactUrls, safeErrorMessage } from './http';
import { parseTemplate } from './import-template';
import type { IngestReport, MarketIngestionService } from './ingestion.service';
import type { MarketSummaryService } from './market-summary.service';
import { defaultClock, type Clock } from './pipeline-journal';
import { ON_DEMAND_SOURCE_IDS, sourceDefinition } from './registry';
import type { MarketStore, SourceRow } from './store';
import type { ConnectorPhase, FetchLike, MarketConnector, SyncContext, TrackedWine } from './types';

/** Budget par défaut d'une passe : tient dans une fonction serverless de 60 s. */
export const DEFAULT_SYNC_BUDGET_MS = 50_000;
/** Une synchronisation `en_cours` plus jeune que ce délai bloque la source. */
export const RUNNING_GUARD_MS = 15 * 60_000;
/** Budget minimal pour démarrer une source (sinon elle attend la passe suivante). */
const MIN_SOURCE_BUDGET_MS = 5_000;
/** Une synthèse de plus de 20 h est recalculée (fenêtres de récence et de tendance). */
const STALE_SUMMARY_MS = 20 * 3_600_000;

const PHASE_ORDER: Record<ConnectorPhase, number> = { change: 0, referentiel: 1, notes: 2, prix: 3, interne: 4 };

export interface SyncServiceOptions {
  fetch?: FetchLike;
  sleep?: (ms: number) => Promise<void>;
  now?: () => Date;
  databaseConfigured?: () => boolean;
  /** Horloge des durées d'étapes (ms) ; figée par les tests et la démonstration. */
  clock?: Clock;
}

type Trigger = 'cron' | 'admin' | 'import' | 'webhook';

/**
 * Le compteur d'observations de la source est à recompter : observations
 * écrites, ou sorties du jeu / réintégrées par la réconciliation (#252 : sans
 * ce second cas, le compteur restait sur les observations retirées).
 */
export function observationsChanged(report: IngestReport | null): boolean {
  if (!report) return false;
  return report.inserted + report.updated + (report.dataset?.excluded ?? 0) + (report.dataset?.restored ?? 0) > 0;
}

function summary(
  sourceId: string,
  status: SyncStatus,
  startedAt: string,
  options: Partial<Omit<SyncRunSummary, 'sourceId' | 'status' | 'startedAt'>> = {},
): SyncRunSummary {
  return {
    id: options.id ?? null,
    sourceId,
    status,
    startedAt,
    finishedAt: options.finishedAt ?? startedAt,
    itemsFetched: options.itemsFetched ?? 0,
    itemsInserted: options.itemsInserted ?? 0,
    itemsUpdated: options.itemsUpdated ?? 0,
    itemsRejected: options.itemsRejected ?? 0,
    rejectionReasons: options.rejectionReasons ?? {},
    error: options.error ?? null,
    steps: options.steps ?? [],
  };
}

/**
 * Orchestration des synchronisations : sources dues (activées, configurées,
 * intervalle écoulé) dans l'ordre change → référentiel → notes → prix →
 * interne, sous un budget de temps global, puis recalcul des synthèses des
 * millésimes touchés (et des plus anciennes) et des indices.
 */
export class MarketSyncService {
  private readonly fetchImpl: FetchLike;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly now: () => Date;
  private readonly dbConfigured: () => boolean;
  private readonly clock: Clock;

  constructor(
    private readonly store: MarketStore,
    private readonly connectors: MarketConnector[],
    private readonly ingestion: MarketIngestionService,
    private readonly summaries: MarketSummaryService,
    options: SyncServiceOptions = {},
  ) {
    this.fetchImpl = options.fetch ?? ((input, init) => fetch(input, init));
    this.sleep = options.sleep ?? defaultSleep;
    this.now = options.now ?? (() => new Date());
    this.dbConfigured = options.databaseConfigured ?? databaseConfigured;
    this.clock = options.clock ?? defaultClock;
  }

  connector(id: string): MarketConnector | undefined {
    return this.connectors.find((c) => c.id === id);
  }

  private notConfiguredSummaries(): SyncRunSummary[] {
    const at = this.now().toISOString();
    return this.connectors.map((c) => summary(c.id, 'ignore', at, { error: 'Base de données non configurée' }));
  }

  /** Passe planifiée (cron) : toutes les sources dues, dans le budget. */
  async runDue(options: { triggeredBy?: Trigger; budgetMs?: number } = {}): Promise<SyncRunSummary[]> {
    if (!this.dbConfigured()) return this.notConfiguredSummaries();
    const startedAt = Date.now();
    const deadline = startedAt + (options.budgetMs ?? envInt('MARKET_SYNC_BUDGET_MS', DEFAULT_SYNC_BUDGET_MS, 5_000, 800_000));
    const now = this.now();
    await this.store.failStaleRuns(new Date(now.getTime() - RUNNING_GUARD_MS).toISOString());

    const rows = new Map((await this.store.listSources()).map((row) => [row.id, row]));
    const due = this.connectors
      .filter((connector) => {
        const row = rows.get(connector.id);
        if (!row?.enabled) return false;
        if (!row.lastSyncAt) return true;
        return now.getTime() - Date.parse(row.lastSyncAt) >= row.syncIntervalMinutes * 60_000;
      })
      .sort((a, b) => PHASE_ORDER[a.phase] - PHASE_ORDER[b.phase]);

    const results: SyncRunSummary[] = [];
    const affected = new Set<string>();
    const unchanged = new Set<string>();
    const shared = this.sharedContext();
    for (const connector of due) {
      const row = rows.get(connector.id)!;
      if (!connector.isConfigured()) {
        results.push(await this.markIgnored(row, connector));
        continue;
      }
      if (deadline - Date.now() < MIN_SOURCE_BUDGET_MS) break; // reprise à la passe suivante
      const result = await this.runSource(connector, row, options.triggeredBy ?? 'cron', deadline, shared);
      results.push(result.summary);
      result.affected.forEach((id) => affected.add(id));
      result.unchanged.forEach((id) => unchanged.add(id));
    }

    await this.recompute(affected, unchanged, deadline, true);
    return results;
  }

  /** Synchronisation forcée d'une source (administrateur), hors intervalle. */
  async run(sourceId: string, triggeredBy: Trigger = 'admin'): Promise<SyncRunSummary[]> {
    const connector = this.connector(sourceId);
    if (!connector) {
      if (sourceId === 'grapeminds') {
        throw new BadRequestException('La source grapeminds ne se synchronise pas : consultation à la demande uniquement (conditions grapeminds)');
      }
      if (sourceDefinition(sourceId)) {
        const reason = ON_DEMAND_SOURCE_IDS.includes(sourceId) ? 'recherche à la demande' : 'import ou recherche à la demande';
        throw new BadRequestException(`La source ${sourceId} ne se synchronise pas (${reason})`);
      }
      throw new NotFoundException(`Source inconnue : ${sourceId}`);
    }
    if (!this.dbConfigured()) return [summary(sourceId, 'ignore', this.now().toISOString(), { error: 'Base de données non configurée' })];
    const deadline = Date.now() + envInt('MARKET_SYNC_BUDGET_MS', DEFAULT_SYNC_BUDGET_MS, 5_000, 800_000);
    const row = (await this.store.listSources()).find((r) => r.id === sourceId);
    if (!row) throw new NotFoundException(`Source absente de market_sources : ${sourceId}`);
    if (!connector.isConfigured()) return [await this.markIgnored(row, connector)];
    const result = await this.runSource(connector, row, triggeredBy, deadline, this.sharedContext());
    await this.recompute(result.affected, result.unchanged, deadline, false);
    return [result.summary];
  }

  /** Import administrateur d'un fichier au format modèle (CSV ou JSON). */
  async importFile(request: ImportRequest): Promise<ImportResult> {
    const source = sourceDefinition(request.sourceId);
    if (!source || !isImportableSource(source)) {
      throw new BadRequestException(`Import impossible dans la source ${request.sourceId}`);
    }
    if (!this.dbConfigured()) throw new ServiceUnavailableException('Base de données non configurée : import indisponible');

    const now = this.now();
    // Étape « import » : lecture et contrôle de format du fichier.
    const parseStart = this.clock();
    const parsed = parseTemplate(request.format, request.content, { allowedKinds: source.produces, now, defaultVenue: source.access === 'licence' ? source.name : undefined });
    const importDurationMs = this.clock() - parseStart;
    const run = await this.store.startRun(source.id, 'import');
    let report: IngestReport | null = null;
    let error: string | null = null;
    try {
      report = await this.ingestion.ingest(
        {
          itemsFetched: parsed.total,
          observations: parsed.observations,
          rejected: parsed.errors.map((e) => ({ reason: 'ligne_invalide', detail: e.reason, line: e.line })),
        },
        { sourceId: source.id, runId: run.id, now, allowCreateWines: true, importDurationMs },
      );
    } catch (caught) {
      error = safeErrorMessage(caught);
    }
    // Une ligne déjà en base à l'identique compte comme écrite (rien à réécrire).
    const written = (report?.inserted ?? 0) + (report?.updated ?? 0) + (report?.unchanged ?? 0);
    const status: SyncStatus = error || (written === 0 && parsed.total > 0) ? 'echec' : report && report.rejected > 0 ? 'partiel' : 'succes';
    const finish = {
      status,
      itemsFetched: parsed.total,
      itemsInserted: report?.inserted ?? 0,
      itemsUpdated: report?.updated ?? 0,
      itemsRejected: report?.rejected ?? parsed.errors.length,
      rejectionReasons: report?.reasons ?? { ligne_invalide: parsed.errors.length },
      error: error ?? (parsed.total === 0 && parsed.errors.length ? parsed.errors[0].reason : null),
      steps: report?.steps ?? [],
    };
    const { finishedAt } = await this.store.finishRun(run.id, finish);
    if (source.id === MANUAL_IMPORT_SOURCE_ID) {
      await this.store.updateSource(source.id, { lastSyncAt: now.toISOString(), lastStatus: status, lastError: finish.error });
    }
    if (observationsChanged(report)) await this.store.refreshObservationCount(source.id);
    const vintages = await this.summaryTargets(report?.affectedVintageIds ?? [], report?.unchangedVintageIds ?? []);
    if (vintages.size) await this.summaries.recompute(vintages);

    const errors = report?.lineErrors ?? parsed.errors.map((e) => ({ line: e.line, reason: e.reason }));
    return {
      ...summary(source.id, status, run.startedAt, { id: run.id, finishedAt, ...finish }),
      errors: [...errors].sort((a, b) => a.line - b.line).slice(0, 1000),
    };
  }

  private sharedContext(): Pick<SyncContext, 'trackedWines' | 'latestFxRates'> {
    let tracked: Promise<TrackedWine[]> | null = null;
    let rates: Promise<Record<string, number>> | null = null;
    const limit = envInt('MARKET_TRACKED_LIMIT', 2000, 1, 100_000);
    return {
      trackedWines: () => (tracked ??= this.store.listTrackedWines(limit)),
      latestFxRates: () => (rates ??= this.store.latestFxRates()),
    };
  }

  /** Source non configurée : statut `ignore`, aucun appel réseau, aucune ligne de journal. */
  private async markIgnored(row: SourceRow, connector: MarketConnector): Promise<SyncRunSummary> {
    const error = `Non configurée : ${connector.missingConfiguration().join(', ') || 'identifiants absents'}`;
    if (row.lastStatus !== 'ignore' || row.lastError !== error) {
      await this.store.updateSource(row.id, { lastStatus: 'ignore', lastError: error });
    }
    return summary(row.id, 'ignore', this.now().toISOString(), { error });
  }

  private async runSource(
    connector: MarketConnector,
    row: SourceRow,
    triggeredBy: Trigger,
    deadline: number,
    shared: Pick<SyncContext, 'trackedWines' | 'latestFxRates'>,
  ): Promise<{ summary: SyncRunSummary; affected: string[]; unchanged: string[] }> {
    const now = this.now();
    if (await this.store.hasRunningRun(row.id, new Date(now.getTime() - RUNNING_GUARD_MS).toISOString())) {
      return { summary: summary(row.id, 'ignore', now.toISOString(), { error: 'Synchronisation déjà en cours' }), affected: [], unchanged: [] };
    }

    const run = await this.store.startRun(row.id, triggeredBy);
    let status: SyncStatus = 'succes';
    let error: string | null = null;
    let report: IngestReport | null = null;
    let affected: string[] = [];
    // Passage interrompu par l'échéance : `last_sync_at` inchangé, la source reste due et reprend au passage suivant.
    let resume = false;
    try {
      if (connector.id === 'prestige-bottles') {
        // Ventes écrites par le déclencheur SQL : seules les synthèses sont à recalculer.
        affected = await this.store.vintagesWithObservationsSince(row.id, row.lastSyncAt);
      } else {
        // Étape « import » : collecte par le connecteur (réseau compris).
        const fetchStart = this.clock();
        const output = await connector.fetch({
          deadline,
          fetch: this.fetchImpl,
          sleep: this.sleep,
          now: this.now,
          lastSyncAt: row.lastSyncAt,
          ...shared,
        });
        const importDurationMs = this.clock() - fetchStart;
        report = await this.ingestion.ingest(output, {
          sourceId: row.id,
          runId: run.id,
          now,
          importDurationMs,
          // Flux licenciés au format modèle : création producteur + vin autorisée.
          allowCreateWines: sourceDefinition(row.id)?.access === 'licence',
          deadline,
        });
        affected = report.affectedVintageIds;
        if (output.partial) status = 'partiel';
        if (output.warnings?.length) error = redactUrls(output.warnings.join(' ; ')).slice(0, 500);
        if (report.partial) {
          // Échéance atteinte pendant l'écriture : clos `partiel`, la suite au passage suivant.
          status = 'partiel';
          resume = true;
          const notice = `Budget de temps atteint : ${report.deferred} observation(s) reportée(s) au passage suivant`;
          error = (error ? `${notice} ; ${error}` : notice).slice(0, 500);
        }
      }
    } catch (caught) {
      status = caught instanceof BudgetExceededError ? 'partiel' : 'echec';
      error = safeErrorMessage(caught);
    }

    const finish = {
      status,
      itemsFetched: report?.fetched ?? affected.length,
      itemsInserted: report?.inserted ?? 0,
      itemsUpdated: report?.updated ?? 0,
      itemsRejected: report?.rejected ?? 0,
      rejectionReasons: report?.reasons ?? {},
      error,
      steps: report?.steps ?? [],
    };
    const { finishedAt } = await this.store.finishRun(run.id, finish);
    await this.store.updateSource(row.id, { ...(resume ? {} : { lastSyncAt: now.toISOString() }), lastStatus: status, lastError: error });
    if (observationsChanged(report)) await this.store.refreshObservationCount(row.id);
    return {
      summary: summary(row.id, status, run.startedAt, { id: run.id, finishedAt, ...finish }),
      affected,
      unchanged: report?.unchangedVintageIds ?? [],
    };
  }

  /**
   * Millésimes dont la synthèse est à recalculer : ceux des observations
   * écrites, plus ceux des observations inchangées dont la synthèse manque ou
   * a plus de 20 h (comme quand chaque passage réécrivait tout ; une synthèse
   * coupée par l'échéance est ainsi rattrapée au passage suivant).
   */
  private async summaryTargets(affected: Iterable<string>, unchanged: Iterable<string>): Promise<Set<string>> {
    const ids = new Set(affected);
    const candidates = [...new Set(unchanged)].filter((id) => !ids.has(id));
    if (candidates.length) {
      const staleBefore = new Date(this.now().getTime() - STALE_SUMMARY_MS).toISOString();
      for (const id of await this.store.vintagesNeedingSummary(candidates, staleBefore)) ids.add(id);
    }
    return ids;
  }

  /**
   * Synthèses des millésimes touchés, puis (passe planifiée) des synthèses les
   * plus anciennes : les fenêtres de récence et de tendance avancent avec le
   * temps même sans nouvelle observation.
   */
  private async recompute(affected: Iterable<string>, unchanged: Iterable<string>, deadline: number, includeStale: boolean): Promise<void> {
    const ids = deadline - Date.now() > MIN_SOURCE_BUDGET_MS ? await this.summaryTargets(affected, unchanged) : new Set(affected);
    if (includeStale && deadline - Date.now() > MIN_SOURCE_BUDGET_MS) {
      const staleBefore = new Date(this.now().getTime() - STALE_SUMMARY_MS).toISOString();
      for (const id of await this.store.staleSummaryVintages(staleBefore, envInt('MARKET_RECOMPUTE_STALE_LIMIT', 300, 0, 10_000))) ids.add(id);
    }
    if (ids.size) await this.summaries.recompute(ids, { deadline, now: this.now });
  }
}
