import { describe, expect, it } from 'vitest';
import { seedTestCellar, TEST_OWNER_ID } from '../bottles/testing/cellar.fixture';
import { NotFoundException } from '@nestjs/common';
import { BottlesService } from '../bottles/bottles.service';
import { MarketValuationService } from '../market/market-valuation.service';
import { LocalSnapshotSource } from '../market/sources/local-snapshot.source';
import { ValuationHistoryService } from '../market/valuation-history.service';
import { InsightsService } from './insights.service';

async function makeService() {
  const bottles = new BottlesService();
  await seedTestCellar(bottles);
  const market = new MarketValuationService([new LocalSnapshotSource()]);
  const history = new ValuationHistoryService();
  return { insights: new InsightsService(bottles, market, history), bottles, history };
}

describe('InsightsService (#69/#70/#73/#81)', () => {
  it('compose valorisation marché, confiance, authenticité et reco pour une bouteille saine', async () => {
    const { insights, bottles } = await makeService();
    const petrus = (await bottles.getAllBottles(TEST_OWNER_ID)).find((b) => b.nom === 'Petrus')!;

    const insight = await insights.getBottleInsight(petrus.id, TEST_OWNER_ID);

    expect(insight.valuation.status).toBe('valide');
    expect(insight.valuation.basis).toBe('ventes-comparables');
    expect(insight.valuation.estimatedMid).toBeGreaterThan(3000);
    expect(insight.valuation.sources.length).toBeGreaterThanOrEqual(3);
    expect(insight.confidence.score).toBeGreaterThan(0);
    expect(insight.authenticity.verdict).toBe('ok');
    expect(insight.recommendation.reasons.length).toBeGreaterThan(0);
  });

  it('suspend la valorisation d\'une bouteille incohérente (#73)', async () => {
    const { insights, bottles } = await makeService();
    const fake = await bottles.createBottle({
      nom: 'Petrus',
      appellation: 'Pomerol',
      region: 'Bourgogne', // incohérent : Petrus est un Pomerol (Bordeaux)
      millesime: '2010',
      quantite: 1,
      valeurUnitaire: 3450,
      confiance: 90,
      liquidite: 80,
      tendance12m: 5,
    }, TEST_OWNER_ID);

    const insight = await insights.getBottleInsight(fake.id, TEST_OWNER_ID);

    expect(insight.authenticity.verdict).toBe('suspect');
    expect(insight.valuation.status).toBe('suspendue');
    expect(insight.valuation.estimatedMid).toBeNull();
    expect(insight.valuation.statusReason).toContain('suspendue');
    expect(insight.confidence.level).toBe('faible');
  });

  it('la confiance reflète l\'absence de comparables (#70)', async () => {
    const { insights, bottles } = await makeService();
    const unknown = await bottles.createBottle({
      nom: 'Domaine Anonyme',
      appellation: 'Chinon',
      region: 'Loire',
      millesime: '2019',
      quantite: 1,
      valeurUnitaire: 20,
      confiance: 60,
      liquidite: 40,
      tendance12m: 1,
    }, TEST_OWNER_ID);

    const insight = await insights.getBottleInsight(unknown.id, TEST_OWNER_ID);
    expect(insight.valuation.basis).toBe('donnees-insuffisantes');
    expect(insight.valuation.status).toBe('donnees-insuffisantes');
    expect(insight.valuation.estimatedLow).toBeNull();
    expect(insight.valuation.estimatedMid).toBeNull();
    expect(insight.valuation.estimatedHigh).toBeNull();
    expect(insight.valuation.statusReason).toContain('Données insuffisantes');
    expect(insight.confidence.level).toBe('faible');
    expect(insight.confidence.reasons.join(' ')).toContain('Aucune vente comparable');
  });

  it("sans cote de marché, la confiance ne s'appuie pas sur une confiance de saisie inconnue (0)", async () => {
    const { insights, bottles, history } = await makeService();
    const scanned = await bottles.createBottle({
      nom: 'Terres de Schistes',
      appellation: 'Saint-Joseph',
      region: 'Rhone',
      millesime: '2018',
      quantite: 1,
      valeurUnitaire: 0,
      confiance: 0,
      liquidite: 0,
      tendance12m: 0,
    }, TEST_OWNER_ID);

    const insight = await insights.getBottleInsight(scanned.id, TEST_OWNER_ID);
    expect(insight.valuation.estimatedMid).toBeNull();
    expect(insight.confidence.score).toBeLessThan(45);
    expect(insight.confidence.reasons.join(' ')).not.toContain('OCR');
    // Rien à archiver : aucune cote chiffrée.
    expect(await history.getHistory(scanned.id, TEST_OWNER_ID)).toHaveLength(0);
    // Pas de recommandation de vente fondée sur une plus-value inventée.
    expect(insight.recommendation.reasons.join(' ')).not.toContain('Cote de marché');
  });

  it('produit la vue cave "actions recommandées" triée et chiffrée (#81)', async () => {
    const { insights, bottles } = await makeService();
    const all = await bottles.getAllBottles(TEST_OWNER_ID);

    const view = await insights.getCellarRecommendations(TEST_OWNER_ID);

    expect(view.items).toHaveLength(all.length);
    expect(view.summary.vendre + view.summary.boire + view.summary.garder).toBe(all.length);
    expect(view.items.every((i) => i.reasons.length > 0)).toBe(true);

    // Tri : les actions "vendre" arrivent avant les "garder".
    const firstGarder = view.items.findIndex((i) => i.action === 'garder');
    const lastVendre = view.items.map((i) => i.action).lastIndexOf('vendre');
    if (firstGarder !== -1 && lastVendre !== -1) {
      expect(lastVendre).toBeLessThan(firstGarder);
    }

    const toSell = view.items.filter((i) => i.action === 'vendre');
    const quoted = toSell.filter((i) => i.marketMidEur !== null);
    const expectedProceeds = quoted.length
      ? quoted.reduce((sum, i) => sum + i.marketMidEur! * i.quantite, 0)
      : null;
    expect(view.summary.produitVenteEstime).toBe(expectedProceeds);
    expect(view.summary.ventesSansCote).toBe(toSell.length - quoted.length);
  });

  it('renvoie 404 pour une bouteille inconnue', async () => {
    const { insights } = await makeService();
    await expect(insights.getBottleInsight('missing', TEST_OWNER_ID)).rejects.toBeInstanceOf(NotFoundException);
  });
});
