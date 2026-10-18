import type { MarketStore, SummaryObservation } from './store';
import { computeSummary } from './summary';

/** Millésimes recalculés par lot (lecture des observations + écriture). */
const RECOMPUTE_BATCH = 100;

export interface RecomputeReport {
  recomputed: number;
  valuationsRecorded: number;
  indicesUpdated: number;
  /** Vrai si le budget de temps a interrompu le recalcul. */
  partial: boolean;
}

/**
 * Recalcul de `wine_market_summary` (et de l'historique `wine_valuations`)
 * pour des millésimes donnés, puis des indices (`refresh_market_indices`).
 */
export class MarketSummaryService {
  constructor(private readonly store: MarketStore) {}

  async recompute(vintageIds: Iterable<string>, options: { deadline?: number; now?: () => Date } = {}): Promise<RecomputeReport> {
    const ids = [...new Set(vintageIds)];
    const report: RecomputeReport = { recomputed: 0, valuationsRecorded: 0, indicesUpdated: 0, partial: false };
    const now = options.now ?? (() => new Date());

    for (let i = 0; i < ids.length; i += RECOMPUTE_BATCH) {
      if (options.deadline && Date.now() > options.deadline - 2_000) {
        report.partial = true;
        break;
      }
      const batch = ids.slice(i, i + RECOMPUTE_BATCH);
      const observations = await this.store.loadObservations(batch);
      const byVintage = new Map<string, SummaryObservation[]>();
      for (const observation of observations) {
        const list = byVintage.get(observation.wineVintageId) ?? [];
        list.push(observation);
        byVintage.set(observation.wineVintageId, list);
      }
      const at = now();
      const computed = batch.map((id) => computeSummary(id, byVintage.get(id) ?? [], at));
      await this.store.upsertSummaries(computed.map((c) => c.summary));
      // Historique : uniquement quand des ventes conclues existent (une ligne par jeu de preuves).
      const valuations = computed.filter((c) => c.valuation.comparables_count > 0).map((c) => c.valuation);
      if (valuations.length) await this.store.insertValuations(valuations);
      report.recomputed += computed.length;
      report.valuationsRecorded += valuations.length;
    }

    if (report.recomputed > 0) report.indicesUpdated = await this.store.refreshIndices();
    return report;
  }
}
