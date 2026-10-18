import { describe, expect, it } from 'vitest';
import { seedTestCellar, TEST_OWNER_ID } from '../bottles/testing/cellar.fixture';
import { BottlesService } from '../bottles/bottles.service';
import { MarketValuationService } from '../market/market-valuation.service';
import { LocalSnapshotSource } from '../market/sources/local-snapshot.source';
import { AnalyticsService } from './analytics.service';

async function makeService() {
  const bottles = new BottlesService();
  await seedTestCellar(bottles);
  const market = new MarketValuationService([new LocalSnapshotSource()]);
  return { analytics: new AnalyticsService(bottles, market), bottles };
}

describe('AnalyticsService (#80)', () => {
  it('calcule le ROI latent depuis les valeurs de marché réelles', async () => {
    const { analytics } = await makeService();
    const result = await analytics.getPortfolioAnalytics(TEST_OWNER_ID);

    expect(result.roi.caveValueEur).toBeGreaterThan(0);
    expect(result.roi.marketValueEur).toBeGreaterThan(0);
    expect(result.roi.latentGainEur).toBe(result.roi.marketValueEur - result.roi.caveValueEur);
    expect(result.roi.latentGainPct).not.toBeNull();
    // Chaque position expose sa plus-value justifiable.
    for (const position of [...result.roi.topGainers, ...result.roi.topLosers]) {
      expect(position.latentGainEur).toBe(position.marketValueEur - position.caveValueEur);
    }
  });

  it('mesure la volatilité pondérée par la valeur avec un niveau lisible', async () => {
    const { analytics } = await makeService();
    const result = await analytics.getPortfolioAnalytics(TEST_OWNER_ID);

    expect(result.volatility.weightedStdDevPct).toBeGreaterThan(0);
    expect(['faible', 'moderee', 'elevee']).toContain(result.volatility.level);
    expect(result.volatility.explanation).toContain('%');
  });

  it('ventile la liquidité en tranches qui totalisent ~100% de la valeur', async () => {
    const { analytics } = await makeService();
    const { liquidity } = await analytics.getPortfolioAnalytics(TEST_OWNER_ID);

    expect(liquidity.weightedScore).toBeGreaterThan(0);
    expect(liquidity.weightedScore).toBeLessThanOrEqual(100);
    const total =
      liquidity.breakdownPct.haute + liquidity.breakdownPct.moyenne + liquidity.breakdownPct.faible;
    expect(total).toBeGreaterThan(99);
    expect(total).toBeLessThan(101);
  });

  it('score de diversification : mono-région = 0, cave seedée diversifiée > 0', async () => {
    const { analytics } = await makeService();
    const diversified = await analytics.getPortfolioAnalytics(TEST_OWNER_ID);
    expect(diversified.diversification.score).toBeGreaterThan(0);
    expect(Object.keys(diversified.diversification.byRegionPct).length).toBeGreaterThan(2);

    const { analytics: monoAnalytics, bottles } = await makeService();
    for (const bottle of await bottles.getAllBottles(TEST_OWNER_ID)) {
      await bottles.deleteBottle(bottle.id, TEST_OWNER_ID);
    }
    await bottles.createBottle({
      nom: 'Seul Vin', appellation: 'Chinon', region: 'Loire', millesime: '2020',
      quantite: 10, valeurUnitaire: 50, confiance: 80, liquidite: 60, tendance12m: 1,
    }, TEST_OWNER_ID);
    const mono = await monoAnalytics.getPortfolioAnalytics(TEST_OWNER_ID);
    expect(mono.diversification.score).toBe(0);
    expect(mono.diversification.level).toBe('faible');
  });

  it('est reproductible (hors horodatage)', async () => {
    const { analytics } = await makeService();
    const a = await analytics.getPortfolioAnalytics(TEST_OWNER_ID);
    const b = await analytics.getPortfolioAnalytics(TEST_OWNER_ID);
    expect({ ...a, asOf: null }).toEqual({ ...b, asOf: null });
  });
});
