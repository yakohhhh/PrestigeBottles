import { describe, expect, it } from 'vitest';
import { seedTestCellar, TEST_OWNER_ID } from '../bottles/testing/cellar.fixture';
import { BottlesService } from '../bottles/bottles.service';
import type { EngineWineMatch, MarketSource } from '../market/market-source.interface';
import { matchDecisionRecord } from '../market/match-status';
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
    // Toutes les bouteilles de la cave de test ont ≥ 3 ventes comparables.
    expect(result.coverage.bottlesWithoutMarketValue).toBe(0);
    expect(result.roi.comparedCaveValueEur).toBe(result.roi.caveValueEur);
    expect(result.roi.latentGainEur).toBe(result.roi.marketValueEur! - result.roi.caveValueEur);
    expect(result.roi.latentGainPct).not.toBeNull();
    // Chaque position expose sa plus-value justifiable.
    for (const position of [...result.roi.topGainers, ...result.roi.topLosers]) {
      expect(position.latentGainEur).toBe(position.marketValueEur! - position.caveValueEur);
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
      liquidity.breakdownPct!.haute + liquidity.breakdownPct!.moyenne + liquidity.breakdownPct!.faible;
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

  it('sépare les bouteilles cotées des bouteilles sans cote (données insuffisantes)', async () => {
    const { analytics, bottles } = await makeService();
    const before = await analytics.getPortfolioAnalytics(TEST_OWNER_ID);
    // Bouteille scannée sans ventes comparables : aucune cote, valeur déclarée 25 €.
    await bottles.createBottle({
      nom: 'Terres de Schistes', appellation: 'Saint-Joseph', region: 'Rhone', millesime: '2018',
      quantite: 2, valeurUnitaire: 25, confiance: 0, liquidite: 0, tendance12m: 0,
    }, TEST_OWNER_ID);

    const result = await analytics.getPortfolioAnalytics(TEST_OWNER_ID);
    expect(result.coverage.bottlesWithoutMarketValue).toBe(2);
    expect(result.coverage.referencesWithoutMarketValue).toBe(1);
    expect(result.coverage.bottlesWithMarketValue).toBe(before.coverage.bottlesWithMarketValue);
    // La valeur de marché ne somme que les bouteilles cotées : rien n'est inventé.
    expect(result.roi.marketValueEur).toBe(before.roi.marketValueEur);
    expect(result.roi.latentGainEur).toBe(before.roi.latentGainEur);
    // La valeur déclarée, elle, couvre toute la cave.
    expect(result.roi.caveValueEur).toBe(before.roi.caveValueEur + 50);
    expect(result.liquidity.referencesWithoutLiquidity).toBe(1);
  });

  it("n'invente ni valeur de marché, ni plus-value, ni volatilité, ni liquidité sans données", async () => {
    const { analytics, bottles } = await makeService();
    for (const bottle of await bottles.getAllBottles(TEST_OWNER_ID)) {
      await bottles.deleteBottle(bottle.id, TEST_OWNER_ID);
    }
    await bottles.createBottle({
      nom: 'Terres de Schistes', appellation: 'Saint-Joseph', region: 'Rhone', millesime: '2018',
      quantite: 1, valeurUnitaire: 25, confiance: 0, liquidite: 0, tendance12m: 0,
    }, TEST_OWNER_ID);

    const result = await analytics.getPortfolioAnalytics(TEST_OWNER_ID);
    expect(result.coverage).toEqual({
      bottlesWithMarketValue: 0,
      bottlesWithoutMarketValue: 1,
      referencesWithMarketValue: 0,
      referencesWithoutMarketValue: 1,
      bottlesToConfirm: 0,
      referencesToConfirm: 0,
    });
    expect(result.roi.caveValueEur).toBe(25);
    expect(result.roi.marketValueEur).toBeNull();
    expect(result.roi.latentGainEur).toBeNull();
    expect(result.roi.latentGainPct).toBeNull();
    expect(result.roi.topGainers).toHaveLength(0);
    expect(result.volatility.weightedStdDevPct).toBeNull();
    expect(result.volatility.level).toBeNull();
    expect(result.volatility.explanation).toContain('Données insuffisantes');
    expect(result.liquidity.weightedScore).toBeNull();
    expect(result.liquidity.breakdownPct).toBeNull();
    // Confiance basée données : faible et explicite, pas un score OCR.
    expect(result.confidence.averageScore).toBeLessThan(45);
    expect(result.confidence.level).toBe('faible');
  });

  it('exclut de la plus-value une bouteille cotée sans valeur déclarée', async () => {
    const { analytics, bottles } = await makeService();
    for (const bottle of await bottles.getAllBottles(TEST_OWNER_ID)) {
      await bottles.deleteBottle(bottle.id, TEST_OWNER_ID);
    }
    await bottles.createBottle({
      nom: 'Petrus', appellation: 'Pomerol', region: 'Bordeaux', millesime: '2010',
      quantite: 1, valeurUnitaire: 0, confiance: 0, liquidite: 0, tendance12m: 0,
    }, TEST_OWNER_ID);

    const result = await analytics.getPortfolioAnalytics(TEST_OWNER_ID);
    expect(result.roi.marketValueEur).toBeGreaterThan(3000);
    expect(result.roi.latentGainEur).toBeNull();
    expect(result.roi.latentGainPct).toBeNull();
    expect(result.diversification.weighting).toBe('quantite');
  });

  it('#254 : un rapprochement infirmé est sans cote, jamais « à confirmer »', async () => {
    const { bottles } = await makeService();
    for (const bottle of await bottles.getAllBottles(TEST_OWNER_ID)) {
      await bottles.deleteBottle(bottle.id, TEST_OWNER_ID);
    }
    // Rapprochement approché (trigramme) proposé pour Petrus : à confirmer tant que le membre n'a rien décidé.
    const match: EngineWineMatch = {
      wineId: 'vin-petrus', wineVintageId: 'petrus-2010', wineName: 'Petrus', vintage: '2010', method: 'trigram', confidence: 0.6,
    };
    const approche: MarketSource = { name: 'rapprochement-approche', findComparables: async () => [], matchWine: async () => match };
    const analytics = new AnalyticsService(bottles, new MarketValuationService([new LocalSnapshotSource()]), [approche]);
    const petrus = { nom: 'Petrus', appellation: 'Pomerol', region: 'Bordeaux' as const, millesime: '2010', valeurUnitaire: 3000, confiance: 0, liquidite: 0, tendance12m: 0 };
    await bottles.createBottle({ ...petrus, quantite: 1 }, TEST_OWNER_ID);
    const confirmee = await bottles.createBottle({ ...petrus, quantite: 2 }, TEST_OWNER_ID);
    const infirmee = await bottles.createBottle({ ...petrus, quantite: 3 }, TEST_OWNER_ID);
    await bottles.recordMarketMatchDecision(confirmee.id, matchDecisionRecord(match, 'confirmer'), TEST_OWNER_ID);
    await bottles.recordMarketMatchDecision(infirmee.id, matchDecisionRecord(match, 'infirmer'), TEST_OWNER_ID);

    const result = await analytics.getPortfolioAnalytics(TEST_OWNER_ID);
    expect(result.coverage).toEqual({
      bottlesWithMarketValue: 2,
      bottlesWithoutMarketValue: 3,
      referencesWithMarketValue: 1,
      referencesWithoutMarketValue: 1,
      bottlesToConfirm: 1,
      referencesToConfirm: 1,
    });
    const positions = [...result.roi.topGainers, ...result.roi.topLosers];
    expect(positions.map((p) => p.bottleId)).toEqual([confirmee.id]);
    // Ni l'une ni l'autre n'entre dans la valeur de marché : seule la bouteille confirmée est cotée.
    expect(result.roi.marketValueEur).toBe(positions[0].marketValueEur);
    expect(result.roi.caveValueEur).toBe(6 * 3000);
  });

  it('est reproductible (hors horodatage)', async () => {
    const { analytics } = await makeService();
    const a = await analytics.getPortfolioAnalytics(TEST_OWNER_ID);
    const b = await analytics.getPortfolioAnalytics(TEST_OWNER_ID);
    expect({ ...a, asOf: null }).toEqual({ ...b, asOf: null });
  });

  it("ne compte une note de confiance comme lecture OCR que pour une bouteille scannée (#266)", async () => {
    const averageScore = async (extra: { confiance: number; scanEngine?: string }) => {
      const { analytics, bottles } = await makeService();
      for (const bottle of await bottles.getAllBottles(TEST_OWNER_ID)) {
        await bottles.deleteBottle(bottle.id, TEST_OWNER_ID);
      }
      await bottles.createBottle({
        nom: 'Terres de Schistes', appellation: 'Saint-Joseph', region: 'Rhone', millesime: '2018',
        quantite: 1, valeurUnitaire: 25, liquidite: 0, tendance12m: 0, ...extra,
      }, TEST_OWNER_ID);
      return (await analytics.getPortfolioAnalytics(TEST_OWNER_ID)).confidence.averageScore;
    };

    const unrated = await averageScore({ confiance: 0 });
    expect(await averageScore({ confiance: 80 })).toBe(unrated);
    expect(await averageScore({ confiance: 80, scanEngine: 'tesseract' })).toBeGreaterThan(unrated!);
  });
});
