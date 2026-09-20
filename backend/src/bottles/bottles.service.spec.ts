import { describe, expect, it } from 'vitest';
import { BottlesService } from './bottles.service';

async function makeService(): Promise<BottlesService> {
  return new BottlesService();
}

describe('BottlesService — CRUD', () => {
  it('crée puis relit une bouteille', async () => {
    const service = await makeService();
    const created = await service.createBottle({
      nom: 'Test Cuvee',
      appellation: 'Test AOC',
      region: 'Loire',
      millesime: '2020',
      quantite: 3,
      valeurUnitaire: 42,
      confiance: 80,
      liquidite: 60,
      tendance12m: 1.5,
    });

    expect(created.id).toBeTruthy();
    expect(await service.getBottleById(created.id)).toEqual(created);
  });

  it('met à jour partiellement une bouteille', async () => {
    const service = await makeService();
    const created = await service.createBottle({
      nom: 'Test', appellation: 'AOC', region: 'Loire', millesime: '2020',
      quantite: 1, valeurUnitaire: 10, confiance: 50, liquidite: 50, tendance12m: 0,
    });

    const updated = await service.updateBottle(created.id, { quantite: 9 });
    expect(updated?.quantite).toBe(9);
    expect(updated?.nom).toBe('Test');
  });

  it('retourne null/false pour un id inconnu', async () => {
    const service = await makeService();
    expect(await service.getBottleById('nope')).toBeNull();
    expect(await service.updateBottle('nope', { quantite: 1 })).toBeNull();
    expect(await service.deleteBottle('nope')).toBe(false);
  });
});

describe('BottlesService — listBottles (pagination/filtres/tri)', () => {
  it('pagine avec les métadonnées attendues', async () => {
    const service = await makeService();
    const page1 = await service.listBottles({ page: 1, pageSize: 5 });

    expect(page1.items).toHaveLength(5);
    expect(page1.total).toBe(12); // seed
    expect(page1.totalPages).toBe(3);
    expect(page1.page).toBe(1);

    const page3 = await service.listBottles({ page: 3, pageSize: 5 });
    expect(page3.items).toHaveLength(2);

    const beyond = await service.listBottles({ page: 10, pageSize: 5 });
    expect(beyond.items).toHaveLength(0);
    expect(beyond.total).toBe(12);
  });

  it('filtre par région', async () => {
    const service = await makeService();
    const result = await service.listBottles({ region: 'Bordeaux', pageSize: 50 });
    expect(result.total).toBeGreaterThan(0);
    expect(result.items.every((b) => b.region === 'Bordeaux')).toBe(true);
  });

  it('filtre par fourchette de prix', async () => {
    const service = await makeService();
    const result = await service.listBottles({ priceMin: 200, priceMax: 500, pageSize: 50 });
    expect(result.items.every((b) => b.valeurUnitaire >= 200 && b.valeurUnitaire <= 500)).toBe(true);
    expect(result.total).toBeGreaterThan(0);
  });

  it('recherche sur le nom et l\'appellation (insensible à la casse)', async () => {
    const service = await makeService();
    const byName = await service.listBottles({ search: 'petrus', pageSize: 50 });
    expect(byName.total).toBe(1);
    expect(byName.items[0].nom).toBe('Petrus');

    const byAppellation = await service.listBottles({ search: 'champagne', pageSize: 50 });
    expect(byAppellation.total).toBeGreaterThanOrEqual(3);
  });

  it('trie par valeur unitaire croissante et décroissante', async () => {
    const service = await makeService();
    const asc = await service.listBottles({ sortBy: 'valeurUnitaire', sortOrder: 'asc', pageSize: 50 });
    const values = asc.items.map((b) => b.valeurUnitaire);
    expect(values).toEqual([...values].sort((a, b) => a - b));

    const desc = await service.listBottles({ sortBy: 'valeurUnitaire', sortOrder: 'desc', pageSize: 50 });
    expect(desc.items[0].valeurUnitaire).toBe(Math.max(...values));
  });

  it('combine filtres + pagination', async () => {
    const service = await makeService();
    const result = await service.listBottles({ region: 'Champagne', page: 1, pageSize: 2 });
    expect(result.items.length).toBeLessThanOrEqual(2);
    expect(result.items.every((b) => b.region === 'Champagne')).toBe(true);
  });
});
