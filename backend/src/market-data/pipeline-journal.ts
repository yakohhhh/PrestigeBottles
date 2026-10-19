import type { PipelineStepName, PipelineStepSummary } from './contract';

/**
 * Journal du pipeline d'ingestion : pour chaque étape, éléments entrants et
 * sortants, refus par motif, durée (ms) et compteurs complémentaires.
 * Persisté dans `sync_runs.steps` (jsonb) et exposé dans `SyncRunSummary.steps`.
 */
export const PIPELINE_STEPS: readonly PipelineStepName[] = [
  'import',
  'nettoyage',
  'normalisation',
  'rapprochement',
  'dedoublonnage',
  'stockage',
  'journalisation',
];

/** Horloge en millisecondes (injectable : les tests et la démonstration la figent). */
export type Clock = () => number;
export const defaultClock: Clock = () => performance.now();

/** Durées arrondies au dixième de milliseconde. */
function roundMs(value: number): number {
  return Math.round(Math.max(0, value) * 10) / 10;
}

export class PipelineJournal {
  private readonly steps = new Map<PipelineStepName, PipelineStepSummary>();

  constructor(private readonly clock: Clock = defaultClock) {
    for (const name of PIPELINE_STEPS) this.steps.set(name, { name, inCount: 0, outCount: 0, rejected: {}, durationMs: 0 });
  }

  step(name: PipelineStepName): PipelineStepSummary {
    return this.steps.get(name)!;
  }

  /** Ajoute des éléments entrants / sortants à une étape. */
  count(name: PipelineStepName, inCount: number, outCount: number): void {
    const step = this.step(name);
    step.inCount += inCount;
    step.outCount += outCount;
  }

  reject(name: PipelineStepName, reason: string, count = 1): void {
    const step = this.step(name);
    step.rejected[reason] = (step.rejected[reason] ?? 0) + count;
  }

  detail(name: PipelineStepName, key: string, count = 1): void {
    if (!count) return;
    const step = this.step(name);
    step.details ??= {};
    step.details[key] = (step.details[key] ?? 0) + count;
  }

  addDuration(name: PipelineStepName, ms: number): void {
    this.step(name).durationMs += ms;
  }

  /** Exécute `fn` en cumulant sa durée sur l'étape (plusieurs passages possibles). */
  async time<T>(name: PipelineStepName, fn: () => Promise<T> | T): Promise<T> {
    const start = this.clock();
    try {
      return await fn();
    } finally {
      this.addDuration(name, this.clock() - start);
    }
  }

  /** Total des refus, toutes étapes (égal à `items_rejected` du passage). */
  totalRejected(): number {
    let total = 0;
    for (const step of this.steps.values()) for (const count of Object.values(step.rejected)) total += count;
    return total;
  }

  toJSON(): PipelineStepSummary[] {
    return PIPELINE_STEPS.map((name) => {
      const step = this.step(name);
      return {
        name,
        inCount: step.inCount,
        outCount: step.outCount,
        rejected: { ...step.rejected },
        durationMs: roundMs(step.durationMs),
        ...(step.details ? { details: { ...step.details } } : {}),
      };
    });
  }
}

function counts(value: unknown): Record<string, number> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const out: Record<string, number> = {};
  for (const [key, count] of Object.entries(value as Record<string, unknown>)) {
    const n = Number(count);
    if (Number.isFinite(n)) out[key] = n;
  }
  return out;
}

/** Colonne `sync_runs.steps` (jsonb) relue → journal typé ; entrées illisibles ignorées. */
export function parsePipelineSteps(value: unknown): PipelineStepSummary[] {
  if (!Array.isArray(value)) return [];
  const out: PipelineStepSummary[] = [];
  for (const item of value) {
    if (!item || typeof item !== 'object') continue;
    const row = item as Record<string, unknown>;
    if (!PIPELINE_STEPS.includes(row.name as PipelineStepName)) continue;
    const details = counts(row.details);
    out.push({
      name: row.name as PipelineStepName,
      inCount: Number(row.inCount) || 0,
      outCount: Number(row.outCount) || 0,
      rejected: counts(row.rejected),
      durationMs: Number(row.durationMs) || 0,
      ...(Object.keys(details).length ? { details } : {}),
    });
  }
  return out;
}
