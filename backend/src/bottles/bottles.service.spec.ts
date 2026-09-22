import { describe, expect, it } from 'vitest';
import { DEV_DEMO_USER_ID } from '../auth/constants';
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
    }, DEV_DEMO_USER_ID);

    expect(created.id).toBeTruthy();
    expect(await service.getBottleById(created.id, DEV_DEMO_USER_ID)).toEqual(created);
  });

  it('met à jour partiellement une bouteille', async () => {
    const service = await makeService();
    const created = await service.createBottle({
      nom: 'Test', appellation: 'AOC', region: 'Loire', millesime: '2020',
      quantite: 1, valeurUnitaire: 10, confiance: 50, liquidite: 50, tendance12m: 0,
    }, DEV_DEMO_USER_ID);

    const updated = await service.updateBottle(created.id, { quantite: 9 }, DEV_DEMO_USER_ID);
    expect(updated?.quantite).toBe(9);
    expect(updated?.nom).toBe('Test');
  });

  it('retourne null/false pour un id inconnu', async () => {
    const service = await makeService();
    expect(await service.getBottleById('nope', DEV_DEMO_USER_ID)).toBeNull();
    expect(await service.updateBottle('nope', { quantite: 1 }, DEV_DEMO_USER_ID)).toBeNull();
    expect(await service.deleteBottle('nope', DEV_DEMO_USER_ID)).toBe(false);
  });
});

describe('BottlesService — listBottles (pagination/filtres/tri)', () => {
  it('pagine avec les métadonnées attendues', async () => {
    const service = await makeService();
    const page1 = await service.listBottles({ page: 1, pageSize: 5 }, DEV_DEMO_USER_ID);

    expect(page1.items).toHaveLength(5);
    expect(page1.total).toBe(12); // seed
    expect(page1.totalPages).toBe(3);
    expect(page1.page).toBe(1);

    const page3 = await service.listBottles({ page: 3, pageSize: 5 }, DEV_DEMO_USER_ID);
    expect(page3.items).toHaveLength(2);

    const beyond = await service.listBottles({ page: 10, pageSize: 5 }, DEV_DEMO_USER_ID);
    expect(beyond.items).toHaveLength(0);
    expect(beyond.total).toBe(12);
  });

  it('filtre par région', async () => {
    const service = await makeService();
    const result = await service.listBottles({ region: 'Bordeaux', pageSize: 50 }, DEV_DEMO_USER_ID);
    expect(result.total).toBeGreaterThan(0);
    expect(result.items.every((b) => b.region === 'Bordeaux')).toBe(true);
  });

  it('filtre par fourchette de prix', async () => {
    const service = await makeService();
    const result = await service.listBottles({ priceMin: 200, priceMax: 500, pageSize: 50 }, DEV_DEMO_USER_ID);
    expect(result.items.every((b) => b.valeurUnitaire >= 200 && b.valeurUnitaire <= 500)).toBe(true);
    expect(result.total).toBeGreaterThan(0);
  });

  it('recherche sur le nom et l\'appellation (insensible à la casse)', async () => {
    const service = await makeService();
    const byName = await service.listBottles({ search: 'petrus', pageSize: 50 }, DEV_DEMO_USER_ID);
    expect(byName.total).toBe(1);
    expect(byName.items[0].nom).toBe('Petrus');

    const byAppellation = await service.listBottles({ search: 'champagne', pageSize: 50 }, DEV_DEMO_USER_ID);
    expect(byAppellation.total).toBeGreaterThanOrEqual(3);
  });

  it('trie par valeur unitaire croissante et décroissante', async () => {
    const service = await makeService();
    const asc = await service.listBottles({ sortBy: 'valeurUnitaire', sortOrder: 'asc', pageSize: 50 }, DEV_DEMO_USER_ID);
    const values = asc.items.map((b) => b.valeurUnitaire);
    expect(values).toEqual([...values].sort((a, b) => a - b));

    const desc = await service.listBottles({ sortBy: 'valeurUnitaire', sortOrder: 'desc', pageSize: 50 }, DEV_DEMO_USER_ID);
    expect(desc.items[0].valeurUnitaire).toBe(Math.max(...values));
  });

  it('combine filtres + pagination', async () => {
    const service = await makeService();
    const result = await service.listBottles({ region: 'Champagne', page: 1, pageSize: 2 }, DEV_DEMO_USER_ID);
    expect(result.items.length).toBeLessThanOrEqual(2);
    expect(result.items.every((b) => b.region === 'Champagne')).toBe(true);
  });
});

describe('BottlesService — isolation par utilisateur (revue PR #103, P1)', () => {
  const OWNER_A = 'user-a';
  const OWNER_B = 'user-b';

  async function makeIsolated() {
    const service = new BottlesService();
    const bottleA = await service.createBottle({
      nom: 'Cuvee A', appellation: 'AOC', region: 'Loire', millesime: '2020',
      quantite: 1, valeurUnitaire: 10, confiance: 50, liquidite: 50, tendance12m: 0,
    }, OWNER_A);
    return { service, bottleA };
  }

  it('B ne voit pas les bouteilles de A (liste, stats, getById)', async () => {
    const { service, bottleA } = await makeIsolated();

    expect(await service.getAllBottles(OWNER_B)).toHaveLength(0);
    expect((await service.listBottles({}, OWNER_B)).total).toBe(0);
    expect((await service.getCellarStats(OWNER_B)).totalBottles).toBe(0);
    // Indistinguable d'une bouteille inexistante.
    expect(await service.getBottleById(bottleA.id, OWNER_B)).toBeNull();
  });

  it('B ne peut ni modifier, ni supprimer, ni déplacer une bouteille de A', async () => {
    const { service, bottleA } = await makeIsolated();

    expect(await service.updateBottle(bottleA.id, { quantite: 99 }, OWNER_B)).toBeNull();
    expect(
      await service.setCustody(bottleA.id, {
        type: 'domicile', since: new Date().toISOString(), sellableInPlace: false, bondedStorage: false,
      }, OWNER_B),
    ).toBeNull();
    expect(await service.deleteBottle(bottleA.id, OWNER_B)).toBe(false);

    // La bouteille de A est intacte.
    const intact = await service.getBottleById(bottleA.id, OWNER_A);
    expect(intact?.quantite).toBe(1);
  });

  it('la cave de démonstration appartient au compte démo uniquement', async () => {
    const service = new BottlesService();
    expect((await service.getAllBottles(DEV_DEMO_USER_ID)).length).toBe(12);
    expect((await service.getAllBottles('quelqu-un-d-autre')).length).toBe(0);
  });
});
