import { describe, expect, it } from 'vitest';
import { DEV_DEMO_USER_ID } from '../auth/constants';
import { NotFoundException } from '@nestjs/common';
import { BottlesService } from '../bottles/bottles.service';
import { MarketValuationService } from '../market/market-valuation.service';
import { LocalSnapshotSource } from '../market/sources/local-snapshot.source';
import { ValuationHistoryService } from '../market/valuation-history.service';
import { InsightsService } from './insights.service';

function makeService() {
  const bottles = new BottlesService();
  const market = new MarketValuationService([new LocalSnapshotSource()]);
  const history = new ValuationHistoryService();
  return { insights: new InsightsService(bottles, market, history), bottles, history };
}

describe('InsightsService (#69/#70/#73/#81)', () => {
  it('compose valorisation marché, confiance, authenticité et reco pour une bouteille saine', async () => {
    const { insights, bottles } = makeService();
    const petrus = (await bottles.getAllBottles(DEV_DEMO_USER_ID)).find((b) => b.nom === 'Petrus')!;

    const insight = await insights.getBottleInsight(petrus.id, DEV_DEMO_USER_ID);

    expect(insight.valuation.status).toBe('valide');
    expect(insight.valuation.basis).toBe('ventes-comparables');
    expect(insight.valuation.estimatedMid).toBeGreaterThan(3000);
    expect(insight.valuation.sources.length).toBeGreaterThanOrEqual(3);
    expect(insight.confidence.score).toBeGreaterThan(0);
    expect(insight.authenticity.verdict).toBe('ok');
    expect(insight.recommendation.reasons.length).toBeGreaterThan(0);
  });

  it('suspend la valorisation d\'une bouteille incohérente (#73)', async () => {
    const { insights, bottles } = makeService();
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
    }, DEV_DEMO_USER_ID);

    const insight = await insights.getBottleInsight(fake.id, DEV_DEMO_USER_ID);

    expect(insight.authenticity.verdict).toBe('suspect');
    expect(insight.valuation.status).toBe('suspendue');
    expect(insight.valuation.estimatedMid).toBeNull();
    expect(insight.valuation.statusReason).toContain('suspendue');
    expect(insight.confidence.level).toBe('faible');
  });

  it('la confiance reflète l\'absence de comparables (#70)', async () => {
    const { insights, bottles } = makeService();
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
    }, DEV_DEMO_USER_ID);

    const insight = await insights.getBottleInsight(unknown.id, DEV_DEMO_USER_ID);
    expect(insight.valuation.basis).toBe('repli-heuristique');
    expect(insight.confidence.level).toBe('faible');
    expect(insight.confidence.reasons.join(' ')).toContain('Aucune vente comparable');
  });

  it('produit la vue cave "actions recommandées" triée et chiffrée (#81)', async () => {
    const { insights, bottles } = makeService();
    const all = await bottles.getAllBottles(DEV_DEMO_USER_ID);

    const view = await insights.getCellarRecommendations(DEV_DEMO_USER_ID);

    expect(view.items).toHaveLength(all.length);
    expect(view.summary.vendre + view.summary.boire + view.summary.garder).toBe(all.length);
    expect(view.items.every((i) => i.reasons.length > 0)).toBe(true);

    // Tri : les actions "vendre" arrivent avant les "garder".
    const firstGarder = view.items.findIndex((i) => i.action === 'garder');
    const lastVendre = view.items.map((i) => i.action).lastIndexOf('vendre');
    if (firstGarder !== -1 && lastVendre !== -1) {
      expect(lastVendre).toBeLessThan(firstGarder);
    }

    const expectedProceeds = view.items
      .filter((i) => i.action === 'vendre')
      .reduce((sum, i) => sum + i.valeurUnitaire * i.quantite, 0);
    expect(view.summary.produitVenteEstime).toBe(expectedProceeds);
  });

  it('renvoie 404 pour une bouteille inconnue', async () => {
    const { insights } = makeService();
    await expect(insights.getBottleInsight('missing', DEV_DEMO_USER_ID)).rejects.toBeInstanceOf(NotFoundException);
  });
});
