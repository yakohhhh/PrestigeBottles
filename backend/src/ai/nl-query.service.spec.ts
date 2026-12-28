import { describe, expect, it } from 'vitest';
import { seedTestCellar, TEST_OWNER_ID } from '../bottles/testing/cellar.fixture';
import { BottlesService } from '../bottles/bottles.service';
import { InsightsService } from '../insights/insights.service';
import { MarketValuationService } from '../market/market-valuation.service';
import { LocalSnapshotSource } from '../market/sources/local-snapshot.source';
import { ValuationHistoryService } from '../market/valuation-history.service';
import { NlQueryService } from './nl-query.service';

async function makeService() {
  const bottles = new BottlesService();
  await seedTestCellar(bottles);
  const market = new MarketValuationService([new LocalSnapshotSource()]);
  const insights = new InsightsService(bottles, market, new ValuationHistoryService());
  return { service: new NlQueryService(bottles, insights), bottles };
}

describe('NlQueryService — parsing (#88)', () => {
  it('détecte une région malgré accents et casse', async () => {
    const { service } = await makeService();
    expect(service.parse('Montre-moi mes Bordeaux').filters.region).toBe('Bordeaux');
    expect(service.parse('mes vins du rhône').filters.region).toBe('Rhone');
  });

  it('détecte les bornes de prix en français', async () => {
    const { service } = await makeService();
    const q = service.parse('mes bouteilles de plus de 500 € et moins de 2000 euros');
    expect(q.filters.priceMin).toBe(500);
    expect(q.filters.priceMax).toBe(2000);
  });

  it('détecte les bornes de millésime', async () => {
    const { service } = await makeService();
    expect(service.parse('mes vins avant 2010').filters.millesimeMax).toBe(2010);
    expect(service.parse('mes vins apres 2012').filters.millesimeMin).toBe(2012);
  });

  it('détecte les intentions valeur / compte / recommandation', async () => {
    const { service } = await makeService();
    expect(service.parse('quelle est la valeur de ma cave ?').intent).toBe('valeur');
    expect(service.parse('combien de bouteilles de champagne ?').intent).toBe('compte');
    const reco = service.parse('que dois-je vendre ce trimestre ?');
    expect(reco.intent).toBe('recommandation');
    expect(reco.filters.action).toBe('vendre');
  });
});

describe('NlQueryService — exécution (#88)', () => {
  it('répond en français avec la valeur totale filtrée', async () => {
    const { service, bottles } = await makeService();
    const result = await service.execute('quelle est la valeur de mes bordeaux ?', TEST_OWNER_ID);

    const all = await bottles.getAllBottles(TEST_OWNER_ID);
    const expected = all
      .filter((b) => b.region === 'Bordeaux')
      .reduce((sum, b) => sum + b.valeurUnitaire * b.quantite, 0);

    expect(result.interpretation.intent).toBe('valeur');
    expect(result.totalValueEur).toBe(expected);
    expect(result.answer).toContain('€');
    expect(result.items.every((b) => b.region === 'Bordeaux')).toBe(true);
  });

  it('compte les bouteilles de champagne', async () => {
    const { service } = await makeService();
    const result = await service.execute('combien de bouteilles de champagne ai-je ?', TEST_OWNER_ID);

    expect(result.items.every((b) => b.region === 'Champagne')).toBe(true);
    expect(result.answer).toMatch(/\d+ bouteilles?/);
  });

  it('filtre par prix minimum', async () => {
    const { service } = await makeService();
    const result = await service.execute('mes bouteilles de plus de 1000 €', TEST_OWNER_ID);
    expect(result.items.length).toBeGreaterThan(0);
    expect(result.items.every((b) => b.valeurUnitaire >= 1000)).toBe(true);
  });

  it('relie les recommandations (#81) aux questions "que garder ?"', async () => {
    const { service } = await makeService();
    const result = await service.execute('que dois-je garder cette annee ?', TEST_OWNER_ID);
    expect(result.interpretation.filters.action).toBe('garder');
    expect(result.answer.length).toBeGreaterThan(0);
  });

  it('« à boire » sans fenêtre sourcée : inconnu, et non « aucune bouteille » (#79)', async () => {
    const { service } = await makeService();
    const result = await service.execute('que dois-je boire cette annee ?', TEST_OWNER_ID);
    expect(result.items).toHaveLength(0);
    expect(result.answer).toContain("la fenêtre de dégustation n'est pas connue");
    // Aucune bouteille dans le périmètre demandé : c'est bien « aucune bouteille ».
    const none = await service.execute('que dois-je boire en alsace de plus de 90000 € ?', TEST_OWNER_ID);
    expect(none.answer).toContain('Aucune bouteille');
  });

  it('répond proprement quand rien ne correspond', async () => {
    const { service } = await makeService();
    const result = await service.execute('mes vins d\'alsace de plus de 90000 €', TEST_OWNER_ID);
    expect(result.items).toHaveLength(0);
    expect(result.answer).toContain('Aucune bouteille');
  });
});
