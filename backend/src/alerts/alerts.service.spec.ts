import { describe, expect, it } from 'vitest';
import { seedTestCellar, TEST_OWNER_ID } from '../bottles/testing/cellar.fixture';
import { BottlesService } from '../bottles/bottles.service';
import { MarketValuationService } from '../market/market-valuation.service';
import type { ComparableSale, MarketSource } from '../market/market-source.interface';
import { LocalSnapshotSource } from '../market/sources/local-snapshot.source';
import { withLang } from '../common/lang';
import { AlertsService } from './alerts.service';

async function makeService(emptyCellar = false) {
  const bottles = new BottlesService();
  if (!emptyCellar) await seedTestCellar(bottles);
  const market = new MarketValuationService([new LocalSnapshotSource()]);
  return { alerts: new AlertsService(bottles, market), bottles };
}

const HOUSES = ["Christie's", "Sotheby's", 'Bonhams', 'Artcurial'];

/**
 * Ventes d'un vin à N jours de la date du jour, dans 4 maisons : 12 derniers
 * mois à 900 €, 12 précédents à 1 000 € (−10 %).
 */
function decliningSource(wine: string, daysAgo: readonly number[] = [30, 120, 400, 500]): MarketSource {
  const day = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
  const sales = daysAgo.map((days, i): ComparableSale => ({
    source: HOUSES[i % HOUSES.length], sourceId: 'test', kind: 'enchere_frais_inclus', wine, millesime: '2018',
    priceEur: days <= 365 ? 900 : 1000, priceEur75cl: days <= 365 ? 900 : 1000, saleDate: day(days), format: 'bouteille',
    venue: HOUSES[i % HOUSES.length],
  }));
  return { name: 'test', findComparables: async ({ nom }) => (nom === wine ? sales : []) };
}

describe('AlertsService (#82)', () => {
  it('signale un pic de valeur quand le marché dépasse nettement la valeur en cave', async () => {
    const { alerts, bottles } = await makeService(true);
    // Petrus 2010 vaut ~3500 € au marché : acheté 2000 € => pic de valeur.
    await bottles.createBottle({
      nom: 'Petrus', appellation: 'Pomerol', region: 'Bordeaux', millesime: '2010',
      quantite: 1, valeurUnitaire: 2000, confiance: 95, liquidite: 90, tendance12m: 5,
    }, TEST_OWNER_ID);

    const result = await alerts.getAlerts(TEST_OWNER_ID);
    const peak = result.items.find((a) => a.type === 'pic-de-valeur');
    expect(peak).toBeDefined();
    expect(peak!.severity).toBe('opportunite');
    expect(peak!.message).toContain('%');
    expect(peak!.message).toContain('ventes comparables');
    expect(peak!.suggestedAction).toBe('Consulter les ventes comparables avant toute décision');
  });

  it.each(['fr', 'es'] as const)('ne renvoie jamais vers la marketplace gelée (#79, #210) — %s', async (language) => {
    const { alerts, bottles } = await makeService(true);
    await bottles.createBottle({
      nom: 'Petrus', appellation: 'Pomerol', region: 'Bordeaux', millesime: '2010',
      quantite: 1, valeurUnitaire: 2000, confiance: 95, liquidite: 90, tendance12m: 5,
    }, TEST_OWNER_ID);

    const { items } = await withLang(language, () => alerts.getAlerts(TEST_OWNER_ID));
    const peak = items.find((a) => a.type === 'pic-de-valeur');
    expect(peak).toBeDefined();
    // Ni la marketplace, ni un conseil de vente : l'écart avec la valeur déclarée ne le justifie pas à lui seul.
    expect(`${peak!.message} ${peak!.suggestedAction}`).not.toMatch(/marketplace|mise en vente|vendre|a la venta|vender/i);
  });

  it("n'émet aucune alerte d'opportunité sans cote de marché (données insuffisantes)", async () => {
    const { alerts, bottles } = await makeService(true);
    // Saint-Joseph sans aucune vente comparable : aucun prix de marché n'existe.
    await bottles.createBottle({
      nom: 'Terres de Schistes', appellation: 'Saint-Joseph', region: 'Rhone', millesime: '2018',
      quantite: 1, valeurUnitaire: 25, confiance: 0, liquidite: 0, tendance12m: 0,
    }, TEST_OWNER_ID);

    const result = await alerts.getAlerts(TEST_OWNER_ID);
    expect(result.items.find((a) => a.type === 'pic-de-valeur')).toBeUndefined();
    expect(result.summary.opportunite).toBe(0);
    expect(result.items.some((a) => /au marché|cote de marché/.test(a.message))).toBe(false);
  });

  it('aucune alerte d\'apogée sans fenêtre de dégustation sourcée (#79)', async () => {
    const { alerts, bottles } = await makeService(true);
    // Barème « Provence : 1 à 6 ans » retiré : la bouteille n'est plus « dépassée » faute de source.
    await bottles.createBottle({
      nom: 'Rosé de Provence', appellation: 'Provence', region: 'Provence', millesime: '2015',
      quantite: 3, valeurUnitaire: 15, confiance: 70, liquidite: 40, tendance12m: 0,
    }, TEST_OWNER_ID);

    const result = await alerts.getAlerts(TEST_OWNER_ID);
    expect(result.items.some((a) => /apogée|apogeo|fenêtre de dégustation/i.test(a.message))).toBe(false);
  });

  it('alerte sur une tendance baissière des ventes, la même que la fiche (#258)', async () => {
    const bottles = new BottlesService();
    const alerts = new AlertsService(bottles, new MarketValuationService([decliningSource('Vin En Baisse')]));
    await bottles.createBottle({
      nom: 'Vin En Baisse', appellation: 'Chinon', region: 'Loire', millesime: '2018',
      quantite: 2, valeurUnitaire: 30, confiance: 70, liquidite: 0, tendance12m: 0,
    }, TEST_OWNER_ID);

    const result = await alerts.getAlerts(TEST_OWNER_ID);
    const alert = result.items.find((a) => a.type === 'tendance-baissiere');
    expect(alert).toBeDefined();
    expect(alert!.message).toContain('-10');
    // 4 ventes sur 36 mois : liquidité moyenne (52), donc pas de conseil de vente rapide.
    expect(alert!.suggestedAction).toBe('Surveiller le marché');
  });

  it('conseille de vendre sur une baisse seulement si la liquidité est « haute » (≥ 75, seuil partagé)', async () => {
    const cases = [
      // 7 ventes, 4 maisons, une vente tous les 86 j : 29 + 20 + 22 = 71, « moyenne » (l'ancien seuil 70 l'aurait dite élevée).
      { days: [30, 100, 200, 300, 400, 500, 600], score: 71, action: 'Surveiller le marché' },
      // 9 ventes, 4 maisons, une vente tous les 67 j : 37,5 + 20 + 22 = 80, « haute ».
      { days: [30, 50, 100, 200, 300, 400, 500, 550, 600], score: 80, action: 'Vendre tant que la liquidité est bonne' },
    ];
    for (const { days, score, action } of cases) {
      const bottles = new BottlesService();
      const market = new MarketValuationService([decliningSource('Vin En Baisse', days)]);
      const alerts = new AlertsService(bottles, market);
      await bottles.createBottle({
        nom: 'Vin En Baisse', appellation: 'Chinon', region: 'Loire', millesime: '2018',
        quantite: 2, valeurUnitaire: 30, confiance: 70, liquidite: 0, tendance12m: 0,
      }, TEST_OWNER_ID);
      const valuation = await market.estimate({ nom: 'Vin En Baisse', millesime: '2018' });
      expect(valuation.liquidity.score).toBe(score);

      const alert = (await alerts.getAlerts(TEST_OWNER_ID)).items.find((a) => a.type === 'tendance-baissiere');
      expect(alert?.suggestedAction).toBe(action);
    }
  });

  it('bouteille suspecte : « faire vérifier » seul, jamais « vendre » à côté (#73, #79)', async () => {
    const regular = Array.from({ length: 20 }, (_, i) => 10 + i * 30);
    const bottles = new BottlesService();
    // Petrus en Bourgogne : incohérent, donc suspecte ; ventes du vin en baisse et nombreuses.
    const alerts = new AlertsService(bottles, new MarketValuationService([decliningSource('Petrus', regular)]));
    const input = { nom: 'Petrus', appellation: 'Pomerol', millesime: '2018', quantite: 1, valeurUnitaire: 0, confiance: 0, liquidite: 0, tendance12m: 0 };
    const suspect = await bottles.createBottle({ ...input, region: 'Bourgogne' }, TEST_OWNER_ID);
    const sound = await bottles.createBottle({ ...input, region: 'Bordeaux' }, TEST_OWNER_ID);

    const { items } = await alerts.getAlerts(TEST_OWNER_ID);
    expect(items.filter((a) => a.bottleId === suspect.id).map((a) => [a.type, a.severity])).toEqual([['incoherence', 'critique']]);
    // Même vin, bouteille cohérente : l'alerte de tendance reste.
    expect(items.find((a) => a.bottleId === sound.id && a.type === 'tendance-baissiere')?.suggestedAction).toContain('Vendre');
  });

  it('ignore la tendance saisie : aucune alerte sans ventes qui la montrent (#258)', async () => {
    const { alerts, bottles } = await makeService(true);
    await bottles.createBottle({
      nom: 'Vin Sans Ventes', appellation: 'Chinon', region: 'Loire', millesime: '2018',
      quantite: 2, valeurUnitaire: 30, confiance: 70, liquidite: 80, tendance12m: -4,
    }, TEST_OWNER_ID);

    const result = await alerts.getAlerts(TEST_OWNER_ID);
    expect(result.items.find((a) => a.type === 'tendance-baissiere')).toBeUndefined();
  });

  it('remonte les incohérences (#73) en priorité critique', async () => {
    const { alerts, bottles } = await makeService(true);
    await bottles.createBottle({
      nom: 'Petrus', appellation: 'Pomerol', region: 'Bourgogne', millesime: '2010',
      quantite: 1, valeurUnitaire: 3450, confiance: 90, liquidite: 80, tendance12m: 5,
    }, TEST_OWNER_ID);

    const result = await alerts.getAlerts(TEST_OWNER_ID);
    expect(result.items[0].type).toBe('incoherence');
    expect(result.items[0].severity).toBe('critique');
    expect(result.summary.critique).toBeGreaterThanOrEqual(1);
  });

  it('trie par sévérité et fournit un résumé cohérent', async () => {
    const { alerts } = await makeService();
    const result = await alerts.getAlerts(TEST_OWNER_ID);

    const order = { critique: 0, opportunite: 1, attention: 2, info: 3 } as const;
    for (let i = 1; i < result.items.length; i++) {
      expect(order[result.items[i - 1].severity]).toBeLessThanOrEqual(order[result.items[i].severity]);
    }
    const totalSummary =
      result.summary.critique + result.summary.opportunite + result.summary.attention + result.summary.info;
    expect(totalSummary).toBe(result.items.length);
  });
});
