import { describe, expect, it, vi } from 'vitest';
import { fakeSupabase } from '../database/testing/fake-supabase';
import { FaitsPublicsConnector } from './connectors/faits-publics.connector';
import { FrankfurterClient } from './connectors/frankfurter.connector';
import {
  DATASET_WITHDRAWAL_PREFIX,
  datasetWithdrawalReason,
  planDatasetWithdrawal,
  valuationCitesWithdrawn,
  type StoredObservationRef,
} from './dataset-withdrawal';
import type { FaitPublic } from './faits-publics.data';
import { MarketIngestionService } from './ingestion.service';
import { FICHES_LEGALITE } from './legalite/fiches.data';
import type { FicheLegalite } from './legalite/legalite';
import { MarketSummaryService } from './market-summary.service';
import { MarketSyncService } from './market-sync.service';
import type { ObservationInsert } from './store';
import { SupabaseMarketStore } from './supabase-store';
import { MemoryMarketStore } from './testing/memory-store';
import type { ConnectorOutput, MarketConnector } from './types';

const NOW = new Date('2026-11-23T12:00:00Z');
const VERSION = '2026-11-23';

const stored = (id: string, externalRef: string | null, overrides: Partial<StoredObservationRef> = {}): StoredObservationRef => ({
  id,
  externalRef,
  wineVintageId: `v-${id}`,
  excluded: false,
  exclusionReason: null,
  ...overrides,
});

describe('planDatasetWithdrawal', () => {
  const snapshot = { externalRefs: ['a', ' b ', 'c'], version: VERSION };

  it('exclut les observations dont la référence a quitté le jeu, avec la version dans le motif', () => {
    const plan = planDatasetWithdrawal([stored('1', 'a'), stored('2', 'b'), stored('3', 'retiree'), stored('4', null)], snapshot);
    expect(plan.exclude.map((row) => row.id)).toEqual(['3', '4']);
    expect(plan.restore).toEqual([]);
    expect(plan.reason).toBe(`${DATASET_WITHDRAWAL_PREFIX} (version ${VERSION})`);
  });

  it('compare les références comme elles sont stockées (espaces retirés, 200 caractères)', () => {
    const long = 'x'.repeat(250);
    const plan = planDatasetWithdrawal([stored('1', 'b'), stored('2', 'x'.repeat(200))], { externalRefs: [' b ', long], version: VERSION });
    expect(plan.exclude).toEqual([]);
  });

  it('est idempotent : une observation déjà exclue n’est pas réécrite', () => {
    const excluded = stored('3', 'retiree', { excluded: true, exclusionReason: datasetWithdrawalReason('2026-11-01') });
    expect(planDatasetWithdrawal([excluded], snapshot)).toMatchObject({ exclude: [], restore: [] });
  });

  it('réintègre une référence revenue dans le jeu, jamais une exclusion manuelle', () => {
    const mine = stored('1', 'a', { excluded: true, exclusionReason: datasetWithdrawalReason('2026-11-01') });
    const manual = stored('2', 'b', { excluded: true, exclusionReason: 'doublon inter-sources' });
    const plan = planDatasetWithdrawal([mine, manual], snapshot);
    expect(plan.restore.map((row) => row.id)).toEqual(['1']);
    expect(plan.exclude).toEqual([]);
  });

  it('retirées : toutes les observations hors du jeu, déjà exclues ou non, quel que soit le motif', () => {
    const plan = planDatasetWithdrawal(
      [
        stored('1', 'a'),
        stored('2', 'retiree'),
        stored('3', 'retiree-avant', { excluded: true, exclusionReason: datasetWithdrawalReason('2026-11-01') }),
        stored('4', 'doublon-retire', { excluded: true, exclusionReason: 'doublon inter-sources' }),
        stored('5', 'b', { excluded: true, exclusionReason: 'lot mixte' }),
      ],
      snapshot,
    );
    expect(plan.withdrawn.map((row) => row.id)).toEqual(['2', '3', '4']);
    expect(plan.exclude.map((row) => row.id)).toEqual(['2']);
  });
});

describe('valuationCitesWithdrawn', () => {
  it('repère une ligne d’historique qui cite une observation retirée (`observationId`)', () => {
    const withdrawn = new Set(['o2']);
    expect(valuationCitesWithdrawn([{ observationId: 'o1' }, { observationId: 'o2', reference: 'x' }], withdrawn)).toBe(true);
    expect(valuationCitesWithdrawn([{ observationId: 'o1' }, { observationId: 'o3' }], withdrawn)).toBe(false);
    for (const odd of [[], null, undefined, 'o2', { observationId: 'o2' }, [null, 'o2', { observationId: 2 }]]) {
      expect(valuationCitesWithdrawn(odd, withdrawn)).toBe(false);
    }
    expect(valuationCitesWithdrawn([{ observationId: 'o2' }], new Set())).toBe(false);
  });
});

/** Trois lots de Sassicaia 2019 vendus dans trois ventes distinctes (une cote), en euros : aucun taux de change. */
const sale = (n: number, overrides: Partial<FaitPublic> = {}): FaitPublic => ({
  wine_name: 'Sassicaia',
  producer: 'Tenuta San Guido',
  vintage: '2019',
  wine_type: 'vin_rouge',
  kind: 'enchere_frais_inclus',
  price: 300 + n * 10,
  currency: 'EUR',
  format: 'bouteille',
  lot_quantity: 1,
  includes_buyer_premium: true,
  buyer_premium_basis: 'publie',
  observed_at: `2026-0${n}-15`,
  country: 'FR',
  venue: `Maison ${n}, Paris`,
  sale_name: `Vente ${n}`,
  lot_number: String(n),
  url: `https://maison-${n}.example/lot/${n}`,
  external_ref: `maison-${n}:2026-0${n}-15:lot-${n}:sassicaia:2019:bouteille`,
  license: 'Fait public cité avec sa source (test)',
  source_title: `Vente ${n}`,
  ...overrides,
});
const ROWS = [sale(1), sale(2), sale(3)];
/** Fiches « autorisé », relues par une personne, des maisons fictives du test. */
const FICHES: FicheLegalite[] = [1, 2, 3].map((n) => ({
  ...FICHES_LEGALITE.find((fiche) => fiche.id === 'bonhams')!,
  id: `maison-${n}`,
  hotes: [`maison-${n}.example`],
  decision: 'autorisé',
  relecteur: 'Relectrice Test',
  typeRelecteur: 'humain',
  revue: '2026-11-01',
}));

/** Connecteur `faits-publics` dont le jeu change d'une synchronisation à l'autre. */
class MutableFaitsPublics implements MarketConnector {
  readonly id = 'faits-publics';
  readonly phase = 'prix' as const;
  rows: FaitPublic[] = ROWS;
  partial = false;
  isConfigured() {
    return true;
  }
  missingConfiguration() {
    return [];
  }
  async fetch(ctx: Parameters<MarketConnector['fetch']>[0]): Promise<ConnectorOutput> {
    const output = await new FaitsPublicsConnector(this.rows, VERSION, FICHES).fetch(ctx);
    return this.partial ? { ...output, partial: true } : output;
  }
}

function setup() {
  const store = MemoryMarketStore.withReferentiel();
  const connector = new MutableFaitsPublics();
  const fetchMock = vi.fn(async () => new Response('{}', { status: 503 }));
  const sync = new MarketSyncService(
    store,
    [connector],
    new MarketIngestionService(store, new FrankfurterClient({ fetch: fetchMock, sleep: async () => {} })),
    new MarketSummaryService(store),
    { fetch: fetchMock, sleep: async () => {}, now: () => NOW, databaseConfigured: () => true },
  );
  const sassicaia2019 = () => store.wines.find((wine) => wine.name === 'Sassicaia')!.vintages.find((v) => v.vintage === '2019')!.id;
  const own = () => store.observations.filter((o) => o.source_id === 'faits-publics');
  return { store, connector, sync, sassicaia2019, own };
}

describe('synchronisation faits-publics : lignes retirées du jeu (revue de #225, bloquant 1)', () => {
  it('exclut les observations retirées, recalcule leur millésime et ne touche pas aux autres sources', async () => {
    const { store, connector, sync, sassicaia2019, own } = setup();
    await sync.run('faits-publics');
    expect(own().filter((o) => !o.excluded)).toHaveLength(3);
    expect(store.summaries.get(sassicaia2019())).toMatchObject({ basis: 'ventes-comparables', comparables_count: 3 });

    // Observation d'une autre source, sans référence dans le jeu : jamais lue ni modifiée.
    const other: ObservationInsert = { ...own()[0], source_id: 'import-manuel', external_ref: 'autre-source:1', dedup_key: 'import-manuel:autre-source:1' };
    await store.upsertObservations([other]);

    connector.rows = [ROWS[0], ROWS[1]];
    const [run] = await sync.run('faits-publics');
    expect(run.status).toBe('succes');
    const removed = own().find((o) => o.external_ref === ROWS[2].external_ref)!;
    expect(removed).toMatchObject({ excluded: true, exclusion_reason: `${DATASET_WITHDRAWAL_PREFIX} (version ${VERSION})` });
    expect(own().filter((o) => !o.excluded)).toHaveLength(2);
    expect(store.observations.find((o) => o.source_id === 'import-manuel')).toMatchObject({ excluded: false });
    // Millésime recalculé : 2 ventes distinctes, plus de cote.
    expect(store.summaries.get(sassicaia2019())).toMatchObject({ basis: 'donnees-insuffisantes', comparables_count: 2 });
    const storage = run.steps.find((step) => step.name === 'stockage');
    expect(storage?.details).toMatchObject({ exclues_hors_jeu: 1 });
  });

  it('supprime de l’historique des cotes les lignes qui citent une vente retirée ; le recalcul en réécrit un propre', async () => {
    const { store, connector, sync, sassicaia2019, own } = setup();
    await sync.run('faits-publics');
    const cited = () => store.valuations.filter((v) => v.wine_vintage_id === sassicaia2019());
    expect(cited()).toHaveLength(1);
    const removed = own().find((o) => o.external_ref === ROWS[2].external_ref)!;
    expect(cited()[0].comparables.map((c) => c.observationId)).toContain(removed.id);
    expect(JSON.stringify(cited()[0].comparables)).toContain(ROWS[2].external_ref);
    // Une ligne d'un autre millésime, sans la vente retirée, est gardée.
    const unrelated = { ...cited()[0], wine_vintage_id: 'autre-millesime', evidence_hash: 'autre', comparables: [{ observationId: 'autre-observation' }] };
    store.valuations.push(unrelated);

    connector.rows = [ROWS[0], ROWS[1]];
    const [run] = await sync.run('faits-publics');
    expect(run.steps.find((step) => step.name === 'stockage')?.details).toMatchObject({ exclues_hors_jeu: 1, historique_cotes_supprime: 1 });
    // Plus aucune copie (source, prix, date, maison, référence) de la vente retirée.
    expect(JSON.stringify(store.valuations)).not.toContain(removed.id);
    expect(JSON.stringify(store.valuations)).not.toContain(ROWS[2].external_ref);
    // Le recalcul a réécrit l'historique du millésime avec les 2 ventes restantes.
    expect(cited()).toHaveLength(1);
    expect(cited()[0]).toMatchObject({ basis: 'donnees-insuffisantes', comparables_count: 2 });
    expect(store.valuations).toContain(unrelated);

    // Rejouée : rien à supprimer.
    const [again] = await sync.run('faits-publics');
    expect(again.steps.find((step) => step.name === 'stockage')?.details?.historique_cotes_supprime).toBeUndefined();
  });

  it('reprend une suppression interrompue : une ligne citant une vente déjà exclue est supprimée à la synchronisation suivante', async () => {
    const { store, connector, sync, sassicaia2019, own } = setup();
    await sync.run('faits-publics');
    const before = store.valuations.find((v) => v.wine_vintage_id === sassicaia2019())!;
    connector.rows = [ROWS[0], ROWS[1]];
    await sync.run('faits-publics');
    expect(store.valuations).not.toContain(before);
    // Ligne réapparue après coup (suppression interrompue, recalcul concurrent) : la vente est déjà exclue.
    store.valuations.push(before);
    const removed = own().find((o) => o.external_ref === ROWS[2].external_ref)!;
    expect(removed.excluded).toBe(true);
    const [run] = await sync.run('faits-publics');
    const details = run.steps.find((step) => step.name === 'stockage')?.details;
    expect(details).toMatchObject({ historique_cotes_supprime: 1 });
    expect(details?.exclues_hors_jeu).toBeUndefined();
    expect(store.valuations).not.toContain(before);
  });

  it('est idempotent et réintègre une ligne revenue dans le jeu', async () => {
    const { store, connector, sync, sassicaia2019, own } = setup();
    await sync.run('faits-publics');
    connector.rows = [ROWS[0], ROWS[1]];
    await sync.run('faits-publics');
    const [again] = await sync.run('faits-publics');
    expect(again.steps.find((step) => step.name === 'stockage')?.details?.exclues_hors_jeu).toBeUndefined();
    expect(own().filter((o) => o.excluded)).toHaveLength(1);

    connector.rows = ROWS;
    const [back] = await sync.run('faits-publics');
    expect(back.steps.find((step) => step.name === 'stockage')?.details).toMatchObject({ reintegrees_au_jeu: 1 });
    expect(own().every((o) => !o.excluded && o.exclusion_reason === null)).toBe(true);
    expect(store.summaries.get(sassicaia2019())).toMatchObject({ basis: 'ventes-comparables', comparables_count: 3 });
  });

  it('ne lève pas une exclusion manuelle et n’exclut rien sur une collecte partielle', async () => {
    const { connector, sync, own } = setup();
    await sync.run('faits-publics');
    Object.assign(own()[0], { excluded: true, exclusion_reason: 'lot mixte' });

    connector.rows = [ROWS[0]];
    connector.partial = true;
    await sync.run('faits-publics');
    expect(own().filter((o) => o.excluded).map((o) => o.exclusion_reason)).toEqual(['lot mixte']);

    connector.partial = false;
    connector.rows = ROWS;
    await sync.run('faits-publics');
    expect(own()[0]).toMatchObject({ excluded: true, exclusion_reason: 'lot mixte' });
  });

  it('un jeu vidé exclut toutes les observations de la source', async () => {
    const { connector, sync, own } = setup();
    await sync.run('faits-publics');
    connector.rows = [];
    const [run] = await sync.run('faits-publics');
    expect(run.itemsFetched).toBe(0);
    expect(own().every((o) => o.excluded)).toBe(true);
  });
});

describe('SupabaseMarketStore.reconcileDataset', () => {
  it('lit les seules observations de la source, exclut et réintègre par lots filtrés', async () => {
    const rows = [
      { id: 'o1', external_ref: 'a', wine_vintage_id: 'v1', excluded: false, exclusion_reason: null },
      { id: 'o2', external_ref: 'retiree', wine_vintage_id: 'v2', excluded: false, exclusion_reason: null },
      { id: 'o3', external_ref: 'b', wine_vintage_id: 'v3', excluded: true, exclusion_reason: datasetWithdrawalReason('2026-11-01') },
      { id: 'o4', external_ref: 'c', wine_vintage_id: 'v4', excluded: true, exclusion_reason: 'doublon inter-sources' },
    ];
    const { db, queries } = fakeSupabase((query) =>
      query.operation === 'select' ? { data: query.table === 'market_observations' ? rows : [] } : { data: null },
    );
    const report = await new SupabaseMarketStore(db).reconcileDataset('faits-publics', { externalRefs: ['a', 'b', 'c'], version: VERSION });

    expect(report).toEqual({ excluded: 1, restored: 1, valuationsPurged: 0, vintageIds: ['v2', 'v3'] });
    const [read, exclude, restore, history] = queries;
    expect(read.table).toBe('market_observations');
    expect(read.has('eq', 'source_id', 'faits-publics')).toBe(true);
    expect(exclude.call('update')).toEqual([{ excluded: true, exclusion_reason: datasetWithdrawalReason(VERSION) }]);
    expect(exclude.has('eq', 'source_id', 'faits-publics') && exclude.has('eq', 'excluded', false)).toBe(true);
    expect(exclude.call('in')).toEqual(['id', ['o2']]);
    expect(restore.call('update')).toEqual([{ excluded: false, exclusion_reason: null }]);
    expect(restore.has('eq', 'excluded', true)).toBe(true);
    expect(restore.call('in')).toEqual(['id', ['o3']]);
    // Historique des cotes lu pour le seul millésime de l'observation retirée ; aucune ligne ne la cite.
    expect(history.table).toBe('wine_valuations');
    expect(history.call('in')).toEqual(['wine_vintage_id', ['v2']]);
    expect(queries).toHaveLength(4);
  });

  it('supprime les lignes d’historique (`wine_valuations`) qui citent une observation retirée, même déjà exclue', async () => {
    const rows = [
      { id: 'o1', external_ref: 'a', wine_vintage_id: 'v1', excluded: false, exclusion_reason: null },
      { id: 'o2', external_ref: 'retiree', wine_vintage_id: 'v2', excluded: false, exclusion_reason: null },
      // Exclue par une synchronisation précédente dont la suppression de l'historique a été interrompue.
      { id: 'o5', external_ref: 'retiree-avant', wine_vintage_id: 'v5', excluded: true, exclusion_reason: datasetWithdrawalReason('2026-11-01') },
    ];
    const valuations = [
      { id: 'h1', wine_vintage_id: 'v2', comparables: [{ observationId: 'o9' }, { observationId: 'o2', source: 'faits-publics', reference: 'retiree' }] },
      { id: 'h2', wine_vintage_id: 'v2', comparables: [{ observationId: 'o9' }] },
      { id: 'h3', wine_vintage_id: 'v5', comparables: [{ observationId: 'o5' }] },
      { id: 'h4', wine_vintage_id: 'v5', comparables: [] },
    ];
    const { db, queries } = fakeSupabase((query) => {
      if (query.operation !== 'select') return { data: null };
      if (query.table === 'market_observations') return { data: rows };
      const vintages = query.call('in')?.[1] as string[];
      return { data: valuations.filter((v) => vintages.includes(v.wine_vintage_id)) };
    });
    const report = await new SupabaseMarketStore(db).reconcileDataset('faits-publics', { externalRefs: ['a'], version: VERSION });

    expect(report).toEqual({ excluded: 1, restored: 0, valuationsPurged: 2, vintageIds: ['v2', 'v5'] });
    const history = queries.filter((query) => query.table === 'wine_valuations');
    const [read, purge] = history;
    expect(read.operation).toBe('select');
    expect(read.call('select')).toEqual(['id, wine_vintage_id, comparables']);
    expect(read.call('in')).toEqual(['wine_vintage_id', ['v2', 'v5']]);
    expect(purge.operation).toBe('delete');
    expect(purge.call('in')).toEqual(['id', ['h1', 'h3']]);
    expect(history).toHaveLength(2);
  });

  it('erreur de suppression de l’historique : la réconciliation échoue (pas de succès silencieux)', async () => {
    const rows = [{ id: 'o2', external_ref: 'retiree', wine_vintage_id: 'v2', excluded: true, exclusion_reason: datasetWithdrawalReason('2026-11-01') }];
    const { db } = fakeSupabase((query) => {
      if (query.table === 'market_observations') return { data: rows };
      if (query.operation === 'select') return { data: [{ id: 'h1', wine_vintage_id: 'v2', comparables: [{ observationId: 'o2' }] }] };
      return { error: { message: 'permission denied' } };
    });
    await expect(new SupabaseMarketStore(db).reconcileDataset('faits-publics', { externalRefs: [], version: VERSION })).rejects.toThrow(/wine_valuations/);
  });

  it('rejouée sans changement, n’écrit rien', async () => {
    const rows = [{ id: 'o1', external_ref: 'a', wine_vintage_id: 'v1', excluded: false, exclusion_reason: null }];
    const { db, queries } = fakeSupabase((query) => (query.operation === 'select' ? { data: rows } : { data: null }));
    expect(await new SupabaseMarketStore(db).reconcileDataset('faits-publics', { externalRefs: ['a'], version: VERSION })).toEqual({
      excluded: 0,
      restored: 0,
      valuationsPurged: 0,
      vintageIds: [],
    });
    expect(queries.filter((query) => query.operation === 'update')).toEqual([]);
    // Aucune observation hors du jeu : l'historique des cotes n'est pas lu.
    expect(queries.filter((query) => query.table === 'wine_valuations')).toEqual([]);
  });
});
