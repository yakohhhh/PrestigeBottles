import { describe, expect, it } from 'vitest';
import { seedTestCellar, TEST_OWNER_ID } from '../bottles/testing/cellar.fixture';
import { BottlesService } from '../bottles/bottles.service';
import type { ComparableSale, EngineWineMatch, MarketSource } from '../market/market-source.interface';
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

/** Ventes à N jours de la date du jour : deux vins, l'un en baisse de 10 %, l'autre en hausse de 10 %. */
function trendingSource(): MarketSource {
  const day = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
  const sale = (wine: string, days: number, price: number, venue: string): ComparableSale => ({
    source: venue, sourceId: 'test', kind: 'enchere_frais_inclus', wine, millesime: '2015',
    priceEur: price, priceEur75cl: price, saleDate: day(days), format: 'bouteille', venue,
  });
  const series = (wine: string, recent: number, prior: number) => [
    sale(wine, 20, recent, "Christie's"), sale(wine, 90, recent, "Sotheby's"), sale(wine, 200, recent, 'Bonhams'),
    sale(wine, 420, prior, 'Artcurial'), sale(wine, 500, prior, "Christie's"),
  ];
  const sales: Record<string, ComparableSale[]> = { 'Vin En Baisse': series('Vin En Baisse', 900, 1000), 'Vin En Hausse': series('Vin En Hausse', 1100, 1000) };
  return { name: 'test', findComparables: async ({ nom }) => sales[nom] ?? [] };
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

  it('volatilité : null quand aucune bouteille cotée n\'a de ventes sur deux ans, jamais tirée des saisies (#258)', async () => {
    // Jeu local : ventes des 12 derniers mois seulement ; les tendances saisies de la cave de test sont ignorées.
    const { analytics } = await makeService();
    const result = await analytics.getPortfolioAnalytics(TEST_OWNER_ID);

    expect(result.volatility.weightedStdDevPct).toBeNull();
    expect(result.volatility.level).toBeNull();
    expect(result.volatility.explanation).toContain('deux ans');
  });

  it('mesure la volatilité des tendances de ventes, pondérée par la cote, avec un niveau lisible (#258)', async () => {
    const bottles = new BottlesService();
    const analytics = new AnalyticsService(bottles, new MarketValuationService([trendingSource()]));
    for (const nom of ['Vin En Baisse', 'Vin En Hausse']) {
      await bottles.createBottle({
        nom, appellation: 'Margaux', region: 'Bordeaux', millesime: '2015',
        quantite: 1, valeurUnitaire: 0, confiance: 0, liquidite: 0, tendance12m: 0,
      }, TEST_OWNER_ID);
    }
    const result = await analytics.getPortfolioAnalytics(TEST_OWNER_ID);

    expect(result.positions.map((p) => [p.nom, p.trend12m.pct]).sort(([a], [b]) => String(a).localeCompare(String(b)))).toEqual([
      ['Vin En Baisse', -10],
      ['Vin En Hausse', 10],
    ]);
    expect(result.volatility.weightedStdDevPct).toBeGreaterThan(0);
    expect(['faible', 'moderee', 'elevee']).toContain(result.volatility.level);
    expect(result.volatility.explanation).toContain('%');
  });

  it('positions : liquidité calculée sur les ventes et expliquée, la saisie est ignorée (#258)', async () => {
    const bottles = new BottlesService();
    const analytics = new AnalyticsService(bottles, new MarketValuationService([trendingSource()]));
    await bottles.createBottle({
      nom: 'Vin En Hausse', appellation: 'Margaux', region: 'Bordeaux', millesime: '2015',
      quantite: 2, valeurUnitaire: 0, confiance: 0, liquidite: 99, tendance12m: 42,
    }, TEST_OWNER_ID);
    await bottles.createBottle({
      nom: 'Vin Sans Ventes', appellation: 'Chinon', region: 'Loire', millesime: '2018',
      quantite: 1, valeurUnitaire: 0, confiance: 0, liquidite: 85, tendance12m: 4.2,
    }, TEST_OWNER_ID);
    const result = await analytics.getPortfolioAnalytics(TEST_OWNER_ID);
    // La cave est listée du plus récent au plus ancien : on cherche par nom, l'ordre dépend de la milliseconde de création.
    const byName = (nom: string) => result.positions.find((p) => p.nom === nom)!;
    const [rated, unknown] = [byName('Vin En Hausse'), byName('Vin Sans Ventes')];

    expect(rated.liquidity).toMatchObject({ salesCount: 5, housesCount: 4, level: 'moyenne' });
    expect(rated.liquidity.score).not.toBe(99);
    expect(rated.liquidity.explanation).toContain('5 ventes distinctes sur 36 mois');
    expect(rated.trend12m.pct).toBe(10);
    // Sans vente : inconnue, pas la saisie (85 / +4,2 %).
    expect(unknown.liquidity.score).toBeNull();
    expect(unknown.trend12m.pct).toBeNull();
    expect(result.liquidity.weightedScore).toBe(rated.liquidity.score);
    expect(result.liquidity.referencesWithoutLiquidity).toBe(1);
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
    // À confirmer comme infirmé : liquidité et tendance retenues, sans prétendre qu'aucune vente n'existe (#258).
    const withheld = result.positions.filter((p) => p.bottleId !== confirmee.id);
    expect(withheld).toHaveLength(2);
    for (const position of withheld) {
      expect(position.liquidity).toMatchObject({ score: null, level: null, explanation: 'Rapprochement à confirmer : les ventes du vin proposé ne sont pas attribuées à cette bouteille.' });
      expect(position.trend12m).toMatchObject({ pct: null, explanation: 'Rapprochement à confirmer : les ventes du vin proposé ne sont pas attribuées à cette bouteille.' });
    }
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
