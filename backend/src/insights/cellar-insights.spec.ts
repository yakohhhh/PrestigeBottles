import { describe, expect, it } from 'vitest';
import { BottlesService } from '../bottles/bottles.service';
import { MarketValuationService } from '../market/market-valuation.service';
import { LocalSnapshotSource } from '../market/sources/local-snapshot.source';
import { ValuationHistoryService } from '../market/valuation-history.service';
import { InsightsService, MAX_HISTORY_BOTTLES, MAX_INSIGHTS_PAGE_SIZE } from './insights.service';

/**
 * #257 : la page Valorisation ne fait plus une requête par référence. Le
 * serveur rend les valorisations de toute la cave par pages, et les
 * historiques de plusieurs bouteilles en une réponse.
 */

const OWNER = 'membre-150';
const OTHER = 'autre-membre';

async function cellarOf(size: number) {
  const bottles = new BottlesService();
  for (let i = 0; i < size; i += 1) {
    await bottles.createBottle(
      {
        nom: i % 3 === 0 ? 'Petrus' : `Cuvée de test ${i}`,
        appellation: 'Pomerol',
        region: 'Bordeaux',
        millesime: '2010',
        quantite: 1 + (i % 4),
        valeurUnitaire: 10 * (i + 1),
        confiance: 0,
        liquidite: 0,
        tendance12m: 0,
      },
      OWNER,
    );
  }
  const foreign = await bottles.createBottle(
    { nom: 'Petrus', appellation: 'Pomerol', region: 'Bordeaux', millesime: '2010', quantite: 1, valeurUnitaire: 3000, confiance: 0, liquidite: 0, tendance12m: 0 },
    OTHER,
  );
  const insights = new InsightsService(bottles, new MarketValuationService([new LocalSnapshotSource()]), new ValuationHistoryService());
  return { bottles, insights, foreign };
}

describe('valorisations groupées de la cave (#257)', () => {
  it('cave de 150 références : 3 requêtes de 50, toutes les références, aucune en double', async () => {
    const { insights } = await cellarOf(150);
    const pages = [];
    for (let page = 1; page <= 3; page += 1) pages.push(await insights.getCellarInsights(OWNER, page, 50));

    expect(pages.map((p) => [p.page, p.items.length, p.total, p.totalPages])).toEqual([
      [1, 50, 150, 3],
      [2, 50, 150, 3],
      [3, 50, 150, 3],
    ]);
    const ids = pages.flatMap((p) => p.items.map((item) => item.bottle.id));
    expect(new Set(ids).size).toBe(150);
    // Calcul serveur complet : chaque élément porte sa valorisation.
    expect(pages.flatMap((p) => p.items).every((item) => ['valide', 'donnees-insuffisantes', 'suspendue', 'rapprochement-a-confirmer'].includes(item.valuation.status))).toBe(true);
    // Les références qui pèsent le plus d'abord (valeur déclarée × quantité).
    const weights = pages.flatMap((p) => p.items).map((item) => item.bottle.valeurUnitaire * item.bottle.quantite);
    expect(weights).toEqual([...weights].sort((a, b) => b - a));
  });

  it('bornes : page au-delà de la dernière ramenée à la dernière, taille plafonnée, cave vide', async () => {
    const { insights } = await cellarOf(5);
    expect(await insights.getCellarInsights(OWNER, 9, 2)).toMatchObject({ page: 3, pageSize: 2, total: 5, totalPages: 3 });
    expect((await insights.getCellarInsights(OWNER, 1, 10_000)).pageSize).toBe(MAX_INSIGHTS_PAGE_SIZE);
    expect(await insights.getCellarInsights('cave-vide', 1, 50)).toEqual({ items: [], total: 0, page: 1, pageSize: 50, totalPages: 1 });
  });

  it('historiques groupés : bouteilles du membre seulement, au plus 100', async () => {
    const { bottles, insights, foreign } = await cellarOf(3);
    const own = await bottles.getAllBottles(OWNER);
    const petrus = own.find((b) => b.nom === 'Petrus')!;
    const histories = await insights.getValuationHistories([...own.map((b) => b.id), foreign.id, 'inconnue'], OWNER);
    expect(Object.keys(histories).sort()).toEqual(own.map((b) => b.id).sort());
    // Mêmes versions que la lecture unitaire.
    expect(histories[petrus.id].length).toBeGreaterThan(0);
    const single = await insights.getValuationHistory(petrus.id, OWNER);
    expect(histories[petrus.id].map((v) => [v.version, v.evidenceHash])).toEqual(single.map((v) => [v.version, v.evidenceHash]));
    expect(histories[foreign.id]).toBeUndefined();
    expect(MAX_HISTORY_BOTTLES).toBe(100);
  });
});
