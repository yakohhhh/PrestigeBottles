import { describe, expect, it } from 'vitest';
import { MarketValuationService } from '../market/market-valuation.service';
import { LocalSnapshotSource } from '../market/sources/local-snapshot.source';
import { toScanValuation } from './scan-valuation';

const market = new MarketValuationService([new LocalSnapshotSource()]);

describe('toScanValuation (cote jointe au scan)', () => {
  it("ne renvoie aucun chiffre pour un vin sans ventes comparables", async () => {
    const valuation = toScanValuation(
      await market.estimate({ nom: 'Terres de Schistes', millesime: '2018', appellation: 'Saint-Joseph' }),
    );

    expect(valuation.basis).toBe('donnees-insuffisantes');
    expect(valuation.estimatedLow).toBeNull();
    expect(valuation.estimatedMid).toBeNull();
    expect(valuation.estimatedHigh).toBeNull();
    expect(valuation.comparablesCount).toBe(0);
    expect(valuation.insufficientReason).toContain('Données insuffisantes');
    // Plus aucune donnée heuristique (liquidité, tendance, confiance inventées).
    expect(valuation).not.toHaveProperty('liquidityScore');
    expect(valuation).not.toHaveProperty('marketTrend');
    expect(valuation).not.toHaveProperty('confidence');
  });

  it('reprend la cote issue des ventes comparables quand elle existe', async () => {
    const estimate = await market.estimate({ nom: 'Petrus', millesime: '2010' });
    const valuation = toScanValuation(estimate);

    expect(valuation.basis).toBe('ventes-comparables');
    expect(valuation.estimatedMid).toBe(estimate.estimatedMid);
    expect(valuation.comparablesCount).toBe(estimate.stats.comparablesCount);
    expect(valuation.sources.length).toBeGreaterThan(0);
    expect(valuation).not.toHaveProperty('insufficientReason');
  });
});
