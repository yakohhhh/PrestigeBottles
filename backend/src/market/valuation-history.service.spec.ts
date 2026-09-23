import { describe, expect, it } from 'vitest';
import { MarketValuationService } from './market-valuation.service';
import { LocalSnapshotSource } from './sources/local-snapshot.source';
import { ValuationHistoryService } from './valuation-history.service';

const QUERY = { nom: 'Petrus', millesime: '2010' };

async function estimate(query = QUERY) {
  const service = new MarketValuationService([new LocalSnapshotSource()]);
  return service.estimate(query);
}

describe('ValuationHistoryService (#72)', () => {
  it('archive une première version avec empreinte et références des comparables', async () => {
    const history = new ValuationHistoryService();
    const valuation = await estimate();

    const version = history.record('b1', QUERY, valuation);

    expect(version.version).toBe(1);
    expect(version.inputsHash).toMatch(/^[a-f0-9]{64}$/);
    expect(version.estimatedMid).toBe(valuation.estimatedMid);
    expect(version.sources.length).toBeGreaterThan(0);
    expect(version.comparableRefs.length).toBe(valuation.comparablesUsed.length);
  });

  it('ne duplique pas les recalculs identiques (confirmation de version)', async () => {
    const history = new ValuationHistoryService();
    const valuation = await estimate();

    history.record('b1', QUERY, valuation);
    history.record('b1', QUERY, valuation);
    history.record('b1', QUERY, valuation);

    const versions = history.getHistory('b1');
    expect(versions).toHaveLength(1);
    expect(versions[0].version).toBe(1);
  });

  it('crée une nouvelle version quand les entrées changent (état #71)', async () => {
    const history = new ValuationHistoryService();
    history.record('b1', QUERY, await estimate());

    const degradedQuery = { ...QUERY, condition: { ullage: 'basse-epaule' as const } };
    history.record('b1', degradedQuery, await estimate(degradedQuery));

    const versions = history.getHistory('b1');
    expect(versions).toHaveLength(2);
    expect(versions[1].version).toBe(2);
    expect(versions[1].inputsHash).not.toBe(versions[0].inputsHash);
    expect(versions[1].estimatedMid).toBeLessThan(versions[0].estimatedMid);
  });

  it('même entrée => même empreinte (auditabilité reproductible)', async () => {
    const a = new ValuationHistoryService();
    const b = new ValuationHistoryService();
    const valuation = await estimate();

    expect(a.record('x', QUERY, valuation).inputsHash).toBe(b.record('y', QUERY, valuation).inputsHash);
  });

  it('isole les historiques par bouteille', async () => {
    const history = new ValuationHistoryService();
    const valuation = await estimate();
    history.record('b1', QUERY, valuation);

    expect(history.getHistory('b2')).toHaveLength(0);
  });
});


it('archive un changement de source même lorsque les prix restent identiques', async () => {
  const history = new ValuationHistoryService();
  const valuation = await estimate();
  history.record('provenance', QUERY, valuation);
  const changed = structuredClone(valuation);
  changed.comparablesUsed[0].reference = 'nouvelle-observation';
  history.record('provenance', QUERY, changed);
  expect(history.getHistory('provenance')).toHaveLength(2);
});
