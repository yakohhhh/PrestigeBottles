import { describe, expect, it } from 'vitest';
import { fakeSupabase } from '../database/testing/fake-supabase';
import { MarketValuationService } from './market-valuation.service';
import { LocalSnapshotSource } from './sources/local-snapshot.source';
import {
  SupabaseValuationHistoryRepository,
  ValuationHistoryService,
  ValuationVersionRow,
  valuationVersionFromRow,
  valuationVersionToRow,
} from './valuation-history.service';

const QUERY = { nom: 'Petrus', millesime: '2010' };
const OWNER = 'proprietaire-1';

async function estimate(query = QUERY) {
  const service = new MarketValuationService([new LocalSnapshotSource()]);
  return service.estimate(query);
}

describe('ValuationHistoryService (#72)', () => {
  it('archive une première version avec empreinte et références des comparables', async () => {
    const history = new ValuationHistoryService();
    const valuation = await estimate();

    const version = (await history.record('b1', OWNER, QUERY, valuation))!;

    expect(version.version).toBe(1);
    expect(version.inputsHash).toMatch(/^[a-f0-9]{64}$/);
    expect(version.estimatedMid).toBe(valuation.estimatedMid);
    expect(version.sources.length).toBeGreaterThan(0);
    expect(version.comparableRefs.length).toBe(valuation.comparablesUsed.length);
  });

  it('ne duplique pas les recalculs identiques (confirmation de version)', async () => {
    const history = new ValuationHistoryService();
    const valuation = await estimate();

    await history.record('b1', OWNER, QUERY, valuation);
    await history.record('b1', OWNER, QUERY, valuation);
    await history.record('b1', OWNER, QUERY, valuation);

    const versions = await history.getHistory('b1', OWNER);
    expect(versions).toHaveLength(1);
    expect(versions[0].version).toBe(1);
  });

  it('crée une nouvelle version quand les entrées changent (état #71)', async () => {
    const history = new ValuationHistoryService();
    await history.record('b1', OWNER, QUERY, await estimate());

    const degradedQuery = { ...QUERY, condition: { ullage: 'basse-epaule' as const } };
    await history.record('b1', OWNER, degradedQuery, await estimate(degradedQuery));

    const versions = await history.getHistory('b1', OWNER);
    expect(versions).toHaveLength(2);
    expect(versions[1].version).toBe(2);
    expect(versions[1].inputsHash).not.toBe(versions[0].inputsHash);
    expect(versions[1].estimatedMid).toBeLessThan(versions[0].estimatedMid);
  });

  it("n'archive rien quand les données de marché sont insuffisantes", async () => {
    const history = new ValuationHistoryService();
    const query = { nom: 'Domaine Inconnu', millesime: '2018', appellation: 'Saint-Joseph' };
    const valuation = await estimate(query);
    expect(valuation.basis).toBe('donnees-insuffisantes');

    expect(await history.record('b1', OWNER, query, valuation)).toBeNull();
    expect(await history.getHistory('b1', OWNER)).toHaveLength(0);
  });

  it('écarte les anciennes versions « repli-heuristique » à la relecture', async () => {
    const history = new ValuationHistoryService();
    await history.record('b1', OWNER, QUERY, await estimate());
    const repository = (history as unknown as { repository: { insert: (v: unknown, o: string) => Promise<unknown> } }).repository;
    const [real] = await history.getHistory('b1', OWNER);
    await repository.insert({ ...real, version: 2, basis: 'repli-heuristique', estimatedMid: 45 }, OWNER);

    const versions = await history.getHistory('b1', OWNER);
    expect(versions).toHaveLength(1);
    expect(versions[0].basis).toBe('ventes-comparables');
  });

  it('même entrée => même empreinte (auditabilité reproductible)', async () => {
    const a = new ValuationHistoryService();
    const b = new ValuationHistoryService();
    const valuation = await estimate();

    expect((await a.record('x', OWNER, QUERY, valuation))!.inputsHash).toBe((await b.record('y', OWNER, QUERY, valuation))!.inputsHash);
  });

  it('isole les historiques par bouteille et par propriétaire', async () => {
    const history = new ValuationHistoryService();
    const valuation = await estimate();
    await history.record('b1', OWNER, QUERY, valuation);

    expect(await history.getHistory('b2', OWNER)).toHaveLength(0);
    expect(await history.getHistory('b1', 'quelqu-un-d-autre')).toHaveLength(0);
  });

  it('archive au centime : un recalcul identique à 0,001 € près confirme la version', async () => {
    const history = new ValuationHistoryService();
    const valuation = await estimate();
    await history.record('b1', OWNER, QUERY, { ...valuation, estimatedMid: valuation.estimatedMid! + 0.001 });
    await history.record('b1', OWNER, QUERY, { ...valuation, estimatedMid: valuation.estimatedMid! + 0.002 });
    expect(await history.getHistory('b1', OWNER)).toHaveLength(1);
  });
});

it('archive un changement de source même lorsque les prix restent identiques', async () => {
  const history = new ValuationHistoryService();
  const valuation = await estimate();
  await history.record('provenance', OWNER, QUERY, valuation);
  const changed = structuredClone(valuation);
  changed.comparablesUsed[0].reference = 'nouvelle-observation';
  await history.record('provenance', OWNER, QUERY, changed);
  expect(await history.getHistory('provenance', OWNER)).toHaveLength(2);
});

const BOTTLE_ID = '6f1c2f8e-1d2b-4c3a-9e4f-5a6b7c8d9e0f';
const ROW: ValuationVersionRow = {
  id: 'f0e1d2c3-b4a5-4697-8879-6a5b4c3d2e1f',
  bottle_id: BOTTLE_ID,
  owner_id: OWNER,
  version: 3,
  recorded_at: '2026-10-01T08:00:00.123456+00:00',
  last_confirmed_at: '2026-10-02T08:00:00+00:00',
  inputs_hash: 'a'.repeat(64),
  evidence_hash: 'b'.repeat(64),
  basis: 'ventes-comparables',
  estimated_low: '2800.00',
  estimated_mid: 3400,
  estimated_high: '3900.50',
  condition_multiplier: '0.9500',
  sources: ['idealwine'],
  comparable_refs: ['idealwine@2026-09-01'],
  fallback_reason: null,
};

describe('bottle_valuation_versions ↔ ValuationVersion', () => {
  it('convertit les numeric et les dates sans perte', () => {
    const version = valuationVersionFromRow(ROW);
    expect(version).toEqual({
      version: 3,
      bottleId: BOTTLE_ID,
      recordedAt: '2026-10-01T08:00:00.123Z',
      lastConfirmedAt: '2026-10-02T08:00:00.000Z',
      inputsHash: 'a'.repeat(64),
      evidenceHash: 'b'.repeat(64),
      basis: 'ventes-comparables',
      estimatedLow: 2800,
      estimatedMid: 3400,
      estimatedHigh: 3900.5,
      conditionMultiplier: 0.95,
      sources: ['idealwine'],
      comparableRefs: ['idealwine@2026-09-01'],
    });
    expect(valuationVersionToRow(version, OWNER)).toMatchObject({ bottle_id: BOTTLE_ID, owner_id: OWNER, version: 3, fallback_reason: null });
  });
});

describe('SupabaseValuationHistoryRepository', () => {
  it('confirme la dernière version identique au lieu d’en insérer une nouvelle', async () => {
    const valuation = await estimate();
    const first = new ValuationHistoryService();
    const reference = (await first.record(BOTTLE_ID, OWNER, QUERY, valuation))!;
    const stored = valuationVersionToRow(reference, OWNER);

    const { db, queries } = fakeSupabase([{ data: stored }, { data: null }]);
    const history = new ValuationHistoryService(new SupabaseValuationHistoryRepository(db));
    const confirmed = (await history.record(BOTTLE_ID, OWNER, QUERY, valuation))!;

    expect(confirmed.version).toBe(reference.version);
    const [latest, confirm] = queries;
    expect(latest.has('eq', 'bottle_id', BOTTLE_ID) && latest.has('eq', 'owner_id', OWNER)).toBe(true);
    expect(latest.call('order')).toEqual(['version', { ascending: false }]);
    expect(confirm.operation).toBe('update');
    expect(confirm.has('eq', 'version', reference.version) && confirm.has('eq', 'owner_id', OWNER)).toBe(true);
  });

  it('insère la version suivante et relit en cas d’écriture concurrente', async () => {
    const valuation = await estimate();
    const { db, queries } = fakeSupabase([
      { data: null },
      { data: null, error: { code: '23505', message: 'duplicate key' } },
      { data: { ...ROW, version: 1 } },
      { data: { ...ROW, version: 2 } },
    ]);
    const history = new ValuationHistoryService(new SupabaseValuationHistoryRepository(db));
    const saved = (await history.record(BOTTLE_ID, OWNER, QUERY, valuation))!;

    expect(saved.version).toBe(2);
    const inserts = queries.filter((query) => query.operation === 'insert');
    expect(inserts).toHaveLength(2);
    expect((inserts[1].call('insert')?.[0] as ValuationVersionRow).version).toBe(2);
    expect((inserts[1].call('insert')?.[0] as ValuationVersionRow).owner_id).toBe(OWNER);
  });

  it('ne requête pas la base pour un identifiant qui n’est pas un UUID', async () => {
    const { db, queries } = fakeSupabase();
    expect(await new SupabaseValuationHistoryRepository(db).list('pas-un-uuid', OWNER)).toEqual([]);
    expect(queries).toHaveLength(0);
  });
});
