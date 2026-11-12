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

  it('transmet la décision de la cote (#70) : même lecture que la cave et la fiche marché', async () => {
    const estimate = await market.estimate({ nom: 'Petrus', millesime: '2010' });
    expect(toScanValuation(estimate).decision).toBe(estimate.decision);
    expect(['indicatif', 'confirmee']).toContain(toScanValuation(estimate).decision);
    const none = await market.estimate({ nom: 'Terres de Schistes', millesime: '2018', appellation: 'Saint-Joseph' });
    expect(toScanValuation(none).decision).toBe('abstention');
    // Contenance non standard : aucune cote, donc abstention même si le 75 cl est coté.
    expect(toScanValuation(estimate, { format: null, volumeMl: 500 }).decision).toBe('abstention');
  });
});

describe('toScanValuation — format lu (#208)', () => {
  it.each([
    ['demi-bouteille', 375, 0.5],
    ['bouteille', 750, 1],
    ['magnum', 1500, 2],
    ['double-magnum', 3000, 4],
    ['jeroboam', 4500, 6],
    ['imperiale', 6000, 8],
  ])('%s : cote de la 75 cl × facteur', async (format, volumeMl, factor) => {
    const estimate = await market.estimate({ nom: 'Petrus', millesime: '2010' });
    const valuation = toScanValuation(estimate, { format, volumeMl });
    expect(valuation.formatFactor).toBe(factor);
    expect(valuation.estimatedMid).toBe(Math.round(estimate.estimatedMid! * factor));
    expect(valuation.estimatedLow).toBe(Math.round(estimate.estimatedLow! * factor));
    expect(valuation.estimatedHigh).toBe(Math.round(estimate.estimatedHigh! * factor));
    expect(valuation).toMatchObject({ format, formatAssumed: false });
  });

  it("un magnum n'affiche jamais la cote d'une 75 cl", async () => {
    const estimate = await market.estimate({ nom: 'Petrus', millesime: '2010' });
    const magnum = toScanValuation(estimate, { format: 'magnum', volumeMl: 1500 });
    expect(magnum.estimatedMid).not.toBe(estimate.estimatedMid);
  });

  it('aucune cote pour une contenance non standard (50 cl)', async () => {
    const estimate = await market.estimate({ nom: 'Petrus', millesime: '2010' });
    const valuation = toScanValuation(estimate, { format: null, volumeMl: 500 });
    expect(valuation).toMatchObject({ basis: 'donnees-insuffisantes', estimatedMid: null, estimatedLow: null, estimatedHigh: null });
    expect(valuation.insufficientReason).toContain('50 cl');
  });

  it('format non lu : cote de la 75 cl, signalée comme supposée', async () => {
    const estimate = await market.estimate({ nom: 'Petrus', millesime: '2010' });
    expect(toScanValuation(estimate)).toMatchObject({ estimatedMid: estimate.estimatedMid, format: 'bouteille', formatFactor: 1, formatAssumed: true });
  });
});
