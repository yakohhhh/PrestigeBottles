import { describe, expect, it, vi } from 'vitest';
import { FrankfurterClient } from './connectors/frankfurter.connector';
import { MarketIngestionService } from './ingestion.service';
import { mapSyncRun } from './market-query.service';
import { MarketSummaryService } from './market-summary.service';
import { MarketSyncService } from './market-sync.service';
import { MemoryMarketQueries } from './memory-query.service';
import { parsePipelineSteps, PIPELINE_STEPS, PipelineJournal } from './pipeline-journal';
import { MemoryMarketStore } from './testing/memory-store';
import type { ConnectorOutput, MarketConnector, RawObservation } from './types';

const NOW = new Date('2026-10-18T12:00:00Z');
const OBSERVATION_STEPS = ['nettoyage', 'normalisation', 'rapprochement', 'dedoublonnage', 'stockage'] as const;

/** Horloge factice : chaque lecture avance d'1 ms (durées déterministes et non nulles). */
function tickingClock() {
  let t = 0;
  return () => (t += 1);
}

function obs(overrides: Partial<RawObservation> = {}): RawObservation {
  return {
    wineName: 'Château Margaux',
    vintage: '2015',
    kind: 'enchere_frais_inclus',
    price: 900,
    currency: 'EUR',
    observedAt: '2026-09-01T10:00:00Z',
    license: 'Contrat test',
    ...overrides,
  };
}

/** Lot couvrant chaque étape : refus du connecteur, du nettoyage, de la normalisation, du rapprochement, doublon de lot. */
const OUTPUT: ConnectorOutput = {
  itemsFetched: 10,
  rejected: [{ reason: 'prix_sans_produit' }],
  observations: [
    obs({ externalRef: 'A' }),
    obs({ externalRef: 'A', price: 950 }), // même clé : fusionnée (la dernière l'emporte)
    obs({ externalRef: 'B', vintage: null }), // nettoyage : millésime
    obs({ externalRef: 'C', wineName: 'Whisky Lagavulin 16' }), // nettoyage : spiritueux
    obs({ externalRef: 'D', price: 30 }), // normalisation : < 50 € / 75 cl
    obs({ externalRef: 'E', currency: 'GBP' }), // normalisation : taux indisponible (Frankfurter en échec)
    obs({ externalRef: 'F', wineName: 'Cuvée inconnue du référentiel' }), // rapprochement
    obs({ externalRef: 'G', format: 'magnum', price: 1800 }),
    obs({ externalRef: 'H', kind: 'enchere_marteau', buyerPremiumPct: 25, price: 700 }),
  ],
};

function setup() {
  const store = new MemoryMarketStore();
  store.addWine({ name: 'Château Margaux', producer: 'Château Margaux', vintages: ['2015'] });
  const failing = new FrankfurterClient({ fetch: vi.fn(async () => new Response('{}', { status: 404 })), sleep: async () => {} });
  return { store, service: new MarketIngestionService(store, failing, tickingClock()) };
}

describe('journal du pipeline (ingestion)', () => {
  it('compte entrées, sorties et refus par motif à chaque étape', async () => {
    const { service } = setup();
    const report = await service.ingest(OUTPUT, { sourceId: 'sothebys', runId: 'run-1', now: NOW, importDurationMs: 12.34 });
    const step = (name: string) => report.steps.find((s) => s.name === name)!;

    expect(report.steps.map((s) => s.name)).toEqual(PIPELINE_STEPS);
    expect(step('import')).toMatchObject({ inCount: 10, outCount: 9, rejected: { prix_sans_produit: 1 }, durationMs: 12.3 });
    expect(step('nettoyage')).toMatchObject({ inCount: 9, outCount: 7, rejected: { millesime_invalide: 1, spiritueux: 1 } });
    expect(step('normalisation')).toMatchObject({ inCount: 7, outCount: 5, rejected: { prix_inferieur_seuil: 1, taux_change_indisponible: 1 } });
    expect(step('normalisation').details).toMatchObject({ 'format_par-defaut': 4, format_publie: 1, frais_acheteur_inclus: 4, frais_acheteur_ajoutes: 1 });
    expect(step('rapprochement')).toMatchObject({ inCount: 5, outCount: 4, rejected: { vin_non_apparie: 1 } });
    expect(step('rapprochement').details).toMatchObject({ methode_exact: 4 });
    expect(step('dedoublonnage')).toMatchObject({ inCount: 4, outCount: 3, rejected: {}, details: { fusionnees_dans_le_lot: 1 } });
    expect(step('stockage')).toMatchObject({ inCount: 3, outCount: 3, details: { inserees: 3 } });
    expect(step('journalisation')).toMatchObject({ inCount: 9, outCount: 9 });

    // De nettoyage à stockage : entrée = sortie + refus (+ lignes fusionnées au dédoublonnage).
    for (const name of OBSERVATION_STEPS) {
      const s = step(name);
      const merged = s.details?.fusionnees_dans_le_lot ?? 0;
      expect(s.inCount, name).toBe(s.outCount + merged + Object.values(s.rejected).reduce((a, b) => a + b, 0));
    }
    // Les refus du journal sont exactement ceux du passage (items_rejected, rejection_reasons).
    const journalRejected = report.steps.flatMap((s) => Object.entries(s.rejected));
    expect(journalRejected.reduce((sum, [, n]) => sum + n, 0)).toBe(report.rejected);
    expect(Object.fromEntries(journalRejected)).toEqual(report.reasons);
    expect(report).toMatchObject({ inserted: 3, updated: 0, rejected: 6 });
    // Horloge factice : chaque étape mesurée a une durée > 0.
    for (const s of report.steps) expect(s.durationMs, s.name).toBeGreaterThan(0);
  });

  it('second passage du même lot : tout est reconnu au dédoublonnage, rien n\'est réécrit', async () => {
    const { service } = setup();
    await service.ingest(OUTPUT, { sourceId: 'sothebys', runId: 'run-1', now: NOW });
    const again = await service.ingest(OUTPUT, { sourceId: 'sothebys', runId: 'run-2', now: NOW });
    expect(again).toMatchObject({ inserted: 0, updated: 0, unchanged: 3 });
    expect(again.steps.find((s) => s.name === 'dedoublonnage')!.details).toMatchObject({ deja_connues: 3 });
    expect(again.steps.find((s) => s.name === 'stockage')).toMatchObject({ inCount: 3, outCount: 3, details: { inchangees: 3 } });
  });

  it('est persisté dans sync_runs.steps et exposé par SyncRunSummary.steps', async () => {
    const { store } = setup();
    const connector: MarketConnector = {
      id: 'sothebys',
      phase: 'prix',
      isConfigured: () => true,
      missingConfiguration: () => [],
      fetch: async () => OUTPUT,
    };
    const failing = new FrankfurterClient({ fetch: async () => new Response('{}', { status: 404 }), sleep: async () => {} });
    const clock = tickingClock();
    const sync = new MarketSyncService(store, [connector], new MarketIngestionService(store, failing, clock), new MarketSummaryService(store), {
      fetch: async () => new Response('{}', { status: 404 }),
      sleep: async () => {},
      now: () => NOW,
      databaseConfigured: () => true,
      clock,
    });
    const [summary] = await sync.run('sothebys');
    expect(summary.steps).toHaveLength(7);
    expect(summary.steps[0]).toMatchObject({ name: 'import', inCount: 10, outCount: 9, durationMs: 1 });
    expect(store.runs[0].steps).toEqual(summary.steps);
    const [listed] = await new MemoryMarketQueries(store).syncRuns();
    expect(listed.steps).toEqual(summary.steps);
  });
});

describe('PipelineJournal', () => {
  it('cumule plusieurs passages sur une même étape et arrondit au dixième de ms', async () => {
    let t = 0;
    const journal = new PipelineJournal(() => t);
    await journal.time('rapprochement', () => {
      t += 1.26;
    });
    await journal.time('rapprochement', async () => {
      t += 2;
    });
    journal.reject('rapprochement', 'vin_non_apparie', 2);
    journal.detail('rapprochement', 'vide', 0);
    const step = journal.toJSON().find((s) => s.name === 'rapprochement')!;
    expect(step).toEqual({ name: 'rapprochement', inCount: 0, outCount: 0, rejected: { vin_non_apparie: 2 }, durationMs: 3.3 });
    expect(journal.totalRejected()).toBe(2);
  });

  it('relit la colonne jsonb en ignorant les entrées illisibles ; absente → []', () => {
    expect(parsePipelineSteps(null)).toEqual([]);
    expect(parsePipelineSteps('oops')).toEqual([]);
    expect(
      parsePipelineSteps([
        { name: 'import', inCount: '4', outCount: 3, rejected: { spiritueux: 1, bad: 'x' }, durationMs: 2.5, details: { taux_de_change: 9 } },
        { name: 'inconnue', inCount: 1 },
        null,
      ]),
    ).toEqual([{ name: 'import', inCount: 4, outCount: 3, rejected: { spiritueux: 1 }, durationMs: 2.5, details: { taux_de_change: 9 } }]);
    // Ligne de sync_runs antérieure à la migration 20261019000300 : pas de colonne `steps`.
    expect(mapSyncRun({ id: 'r', source_id: 's', status: 'succes', started_at: '2026-10-19T00:00:00Z' }).steps).toEqual([]);
  });
});
