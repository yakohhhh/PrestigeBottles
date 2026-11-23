import { describe, expect, it } from 'vitest';
import { fakeSupabase } from '../database/testing/fake-supabase';
import { BottlesService } from './bottles.service';
import {
  bottleFromRow,
  bottlePatchToRow,
  bottleToRow,
  CellarBottleRow,
  SupabaseBottlesRepository,
} from './supabase-bottles.repository';
import { seedTestCellar, TEST_OWNER_ID } from './testing/cellar.fixture';

async function makeService(): Promise<BottlesService> {
  const service = new BottlesService();
  await seedTestCellar(service);
  return service;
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
    }, TEST_OWNER_ID);

    expect(created.id).toBeTruthy();
    expect(await service.getBottleById(created.id, TEST_OWNER_ID)).toEqual(created);
  });

  it('conserve le code-barres lu au scan, en mémoire comme en base', async () => {
    const service = await makeService();
    const created = await service.createBottle({
      nom: 'Terres de Schistes', appellation: 'Saint-Joseph', region: 'Rhone', millesime: '2018',
      quantite: 1, valeurUnitaire: 45, confiance: 0, liquidite: 0, tendance12m: 0, barcode: '3760093623957',
    }, TEST_OWNER_ID);
    expect(created.barcode).toBe('3760093623957');
    expect(bottleToRow(created).barcode).toBe('3760093623957');
    expect(bottleFromRow(bottleToRow(created)).barcode).toBe('3760093623957');
  });

  it('met à jour partiellement une bouteille', async () => {
    const service = await makeService();
    const created = await service.createBottle({
      nom: 'Test', appellation: 'AOC', region: 'Loire', millesime: '2020',
      quantite: 1, valeurUnitaire: 10, confiance: 50, liquidite: 50, tendance12m: 0,
    }, TEST_OWNER_ID);

    const updated = await service.updateBottle(created.id, { quantite: 9 }, TEST_OWNER_ID);
    expect(updated?.quantite).toBe(9);
    expect(updated?.nom).toBe('Test');
  });

  it('retourne null/false pour un id inconnu', async () => {
    const service = await makeService();
    expect(await service.getBottleById('nope', TEST_OWNER_ID)).toBeNull();
    expect(await service.updateBottle('nope', { quantite: 1 }, TEST_OWNER_ID)).toBeNull();
    expect(await service.deleteBottle('nope', TEST_OWNER_ID)).toBe(false);
  });
});

describe('BottlesService — listBottles (pagination/filtres/tri)', () => {
  it('pagine avec les métadonnées attendues', async () => {
    const service = await makeService();
    const page1 = await service.listBottles({ page: 1, pageSize: 5 }, TEST_OWNER_ID);

    expect(page1.items).toHaveLength(5);
    expect(page1.total).toBe(12); // fixture
    expect(page1.totalPages).toBe(3);
    expect(page1.page).toBe(1);

    const page3 = await service.listBottles({ page: 3, pageSize: 5 }, TEST_OWNER_ID);
    expect(page3.items).toHaveLength(2);

    const beyond = await service.listBottles({ page: 10, pageSize: 5 }, TEST_OWNER_ID);
    expect(beyond.items).toHaveLength(0);
    expect(beyond.total).toBe(12);
  });

  it('filtre par région', async () => {
    const service = await makeService();
    const result = await service.listBottles({ region: 'Bordeaux', pageSize: 50 }, TEST_OWNER_ID);
    expect(result.total).toBeGreaterThan(0);
    expect(result.items.every((b) => b.region === 'Bordeaux')).toBe(true);
  });

  it('filtre par fourchette de prix', async () => {
    const service = await makeService();
    const result = await service.listBottles({ priceMin: 200, priceMax: 500, pageSize: 50 }, TEST_OWNER_ID);
    expect(result.items.every((b) => b.valeurUnitaire >= 200 && b.valeurUnitaire <= 500)).toBe(true);
    expect(result.total).toBeGreaterThan(0);
  });

  it('recherche sur le nom et l\'appellation (insensible à la casse)', async () => {
    const service = await makeService();
    const byName = await service.listBottles({ search: 'petrus', pageSize: 50 }, TEST_OWNER_ID);
    expect(byName.total).toBe(1);
    expect(byName.items[0].nom).toBe('Petrus');

    const byAppellation = await service.listBottles({ search: 'champagne', pageSize: 50 }, TEST_OWNER_ID);
    expect(byAppellation.total).toBeGreaterThanOrEqual(3);
  });

  it('recherche sans tenir compte des accents', async () => {
    const service = await makeService();
    await service.createBottle({
      nom: 'Château Rayas', appellation: 'Châteauneuf-du-Pape', region: 'Rhone', millesime: '2016',
      quantite: 1, valeurUnitaire: 900, confiance: 80, liquidite: 60, tendance12m: 2,
    }, TEST_OWNER_ID);
    expect((await service.listBottles({ search: 'chateauneuf', pageSize: 50 }, TEST_OWNER_ID)).items.map((b) => b.nom)).toEqual(['Château Rayas']);
  });

  it('enregistre les scores en entiers et accepte une valeur sous 50 € (cave privée)', async () => {
    const service = new BottlesService();
    const created = await service.createBottle({
      nom: 'Vin de table', appellation: 'Vin de France', region: 'Autre', millesime: 'NV',
      quantite: 1, valeurUnitaire: 8, confiance: 72.6, liquidite: 10.2, tendance12m: 0,
    }, TEST_OWNER_ID);
    expect(created).toMatchObject({ valeurUnitaire: 8, confiance: 73, liquidite: 10 });
  });

  it('trie par valeur unitaire croissante et décroissante', async () => {
    const service = await makeService();
    const asc = await service.listBottles({ sortBy: 'valeurUnitaire', sortOrder: 'asc', pageSize: 50 }, TEST_OWNER_ID);
    const values = asc.items.map((b) => b.valeurUnitaire);
    expect(values).toEqual([...values].sort((a, b) => a - b));

    const desc = await service.listBottles({ sortBy: 'valeurUnitaire', sortOrder: 'desc', pageSize: 50 }, TEST_OWNER_ID);
    expect(desc.items[0].valeurUnitaire).toBe(Math.max(...values));
  });

  it('combine filtres + pagination', async () => {
    const service = await makeService();
    const result = await service.listBottles({ region: 'Champagne', page: 1, pageSize: 2 }, TEST_OWNER_ID);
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

  it('démarre sans cave de démonstration', async () => {
    const service = new BottlesService();
    expect(await service.getAllBottles(TEST_OWNER_ID)).toEqual([]);
    expect((await service.listBottles({}, TEST_OWNER_ID)).total).toBe(0);
  });
});

// ─── Dépôt Supabase (client simulé) ──────────────────────────────────────────

const OWNER_ID = '3f2a1b0c-9d8e-4f7a-8b6c-5d4e3f2a1b0c';
const BOTTLE_ID = 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d';
const ROW: CellarBottleRow = {
  id: BOTTLE_ID,
  owner_id: OWNER_ID,
  wine_vintage_id: null,
  nom: 'Château Margaux',
  appellation: 'Margaux',
  region: 'Bordeaux',
  millesime: '2015',
  quantite: 2,
  valeur_unitaire: '890.00',
  confiance: 94,
  liquidite: 91,
  tendance_12m: '7.20',
  color: 'Rouge',
  condition: { ullage: 'dans-le-goulot', owc: true },
  custody: null,
  added_at: '2026-10-18T08:00:00.123456+00:00',
  updated_at: '2026-10-18T08:00:00+00:00',
};

describe('cellar_bottles ↔ Bottle', () => {
  it('convertit les colonnes snake_case vers le format de l’API', () => {
    expect(bottleFromRow(ROW)).toEqual({
      id: BOTTLE_ID, ownerId: OWNER_ID, nom: 'Château Margaux', appellation: 'Margaux', region: 'Bordeaux',
      millesime: '2015', quantite: 2, valeurUnitaire: 890, confiance: 94, liquidite: 91, tendance12m: 7.2,
      addedAt: '2026-10-18T08:00:00.123Z', color: 'Rouge', condition: { ullage: 'dans-le-goulot', owc: true },
    });
  });

  it('n’écrit que les champs fournis, null efface', () => {
    expect(bottlePatchToRow({ quantite: 3, valeurUnitaire: 12.5, color: null, custody: undefined }))
      .toEqual({ quantite: 3, valeur_unitaire: 12.5, color: null });
    expect(bottleToRow(bottleFromRow(ROW))).toMatchObject({ owner_id: OWNER_ID, tendance_12m: 7.2, custody: null });
  });
});

describe('SupabaseBottlesRepository', () => {
  it('filtre chaque lecture par propriétaire et pousse filtres, tri et pagination en SQL', async () => {
    const { db, queries } = fakeSupabase([{ data: [ROW], count: 25 }]);
    const service = new BottlesService(new SupabaseBottlesRepository(db));
    const page = await service.listBottles(
      { search: 'chateau', region: 'Bordeaux', priceMin: 100, priceMax: 1000, sortBy: 'valeurUnitaire', sortOrder: 'asc', page: 2, pageSize: 10 },
      OWNER_ID,
    );

    expect(page).toMatchObject({ total: 25, page: 2, pageSize: 10, totalPages: 3 });
    expect(page.items[0].valeurUnitaire).toBe(890);
    const [list] = queries;
    expect(list.table).toBe('cellar_bottles');
    expect(list.has('eq', 'owner_id', OWNER_ID)).toBe(true);
    expect(list.has('eq', 'region', 'Bordeaux')).toBe(true);
    expect(list.has('gte', 'valeur_unitaire', 100) && list.has('lte', 'valeur_unitaire', 1000)).toBe(true);
    expect(String(list.call('or')?.[0])).toMatch(/^nom\.imatch\."[^"]+",appellation\.imatch\."[^"]+"$/);
    expect(list.all('order')[0]).toEqual(['valeur_unitaire', { ascending: true }]);
    expect(list.call('range')).toEqual([10, 19]);
  });

  it('met à jour et supprime uniquement les bouteilles du propriétaire', async () => {
    const { db, queries } = fakeSupabase([{ data: { ...ROW, quantite: 5 } }, { data: [] }]);
    const service = new BottlesService(new SupabaseBottlesRepository(db));

    expect((await service.updateBottle(BOTTLE_ID, { quantite: 5, confiance: 80.4 }, OWNER_ID))?.quantite).toBe(5);
    expect(await service.deleteBottle(BOTTLE_ID, 'autre-proprietaire')).toBe(false);

    const [update, remove] = queries;
    expect(update.call('update')).toEqual([{ quantite: 5, confiance: 80 }]);
    expect(update.has('eq', 'id', BOTTLE_ID) && update.has('eq', 'owner_id', OWNER_ID)).toBe(true);
    expect(remove.operation).toBe('delete');
    expect(remove.has('eq', 'owner_id', 'autre-proprietaire')).toBe(true);
  });

  it('enregistre la garde (custody jsonb) et calcule les statistiques de la cave', async () => {
    const custody = { type: 'entrepot-pro' as const, warehouseId: 'wh', warehouseName: 'Entrepôt', since: '2026-10-18T00:00:00.000Z', sellableInPlace: true, bondedStorage: false };
    const { db, queries } = fakeSupabase([
      { data: { ...ROW, custody } },
      { data: [ROW, { ...ROW, id: 'b', quantite: 1, valeur_unitaire: 100, region: 'Loire', confiance: 50 }] },
    ]);
    const service = new BottlesService(new SupabaseBottlesRepository(db));
    expect((await service.setCustody(BOTTLE_ID, custody, OWNER_ID))?.custody).toEqual(custody);
    expect(await service.getCellarStats(OWNER_ID)).toEqual({
      totalBottles: 3, totalReferences: 2, totalValue: 1880, averageConfidence: 72, byRegion: { Bordeaux: 2, Loire: 1 },
    });
    expect(queries[0].call('update')).toEqual([{ custody }]);
    expect(queries[1].has('eq', 'owner_id', OWNER_ID)).toBe(true);
  });

  it('ignore un identifiant qui n’est pas un UUID sans interroger la base', async () => {
    const { db, queries } = fakeSupabase();
    const service = new BottlesService(new SupabaseBottlesRepository(db));
    expect(await service.getBottleById('missing', OWNER_ID)).toBeNull();
    expect(await service.deleteBottle('missing', OWNER_ID)).toBe(false);
    expect(queries).toHaveLength(0);
  });
});

describe('trace du scan enregistrée avec la bouteille (#209)', () => {
  const SCAN = {
    scanDecision: 'corriger' as const,
    scanDecisionReason: 'Producteur Vega Sicilia : 3 cuvées au référentiel, choisissez la vôtre.',
    scanWineId: 'vega-sicilia-valbuena-5',
    scanEngine: 'tesseract',
    scanCorrected: true,
  };
  const INPUT = { nom: 'Vega Sicilia Valbuena 5º', appellation: 'Ribera del Duero', region: 'RiberaDelDuero' as const, millesime: '2012', quantite: 1, valeurUnitaire: 0, confiance: 0, liquidite: 0, tendance12m: 0 };

  it('conserve décision, raison, vin retenu, moteur et correction (mémoire)', async () => {
    const service = new BottlesService();
    const created = await service.createBottle({ ...INPUT, ...SCAN }, OWNER_ID);
    expect(created).toMatchObject(SCAN);
    expect(await service.getBottleById(created.id, OWNER_ID)).toMatchObject(SCAN);
  });

  it('borne la raison à 500 caractères et n’ajoute rien hors scan', async () => {
    const service = new BottlesService();
    const long = await service.createBottle({ ...INPUT, scanDecision: "s'abstenir", scanDecisionReason: 'x'.repeat(800) }, OWNER_ID);
    expect(long.scanDecisionReason).toHaveLength(500);
    const manual = await service.createBottle(INPUT, OWNER_ID);
    for (const key of Object.keys(SCAN)) expect(manual).not.toHaveProperty(key);
  });

  it('écrit et relit les colonnes scan_* (Supabase)', async () => {
    const service = new BottlesService();
    const created = await service.createBottle({ ...INPUT, ...SCAN }, OWNER_ID);
    const row = bottleToRow(created);
    expect(row).toMatchObject({
      scan_decision: 'corriger',
      scan_decision_reason: SCAN.scanDecisionReason,
      scan_wine_id: 'vega-sicilia-valbuena-5',
      scan_engine: 'tesseract',
      scan_corrected: true,
    });
    expect(bottleFromRow(row)).toMatchObject(SCAN);
    // Saisie manuelle : aucune colonne du scan envoyée (base sans la migration acceptée).
    expect(Object.keys(bottleToRow(await service.createBottle(INPUT, OWNER_ID))).filter((key) => key.startsWith('scan_'))).toEqual([]);
    expect(bottleFromRow({ ...ROW, scan_decision: null, scan_corrected: false })).toMatchObject({ scanCorrected: false });
    expect(bottleFromRow({ ...ROW, scan_decision: null })).not.toHaveProperty('scanDecision');
  });

  it('insère la trace du scan dans cellar_bottles', async () => {
    const { db, queries } = fakeSupabase([{ data: { ...ROW, scan_decision: 'confirmer', scan_wine_id: 'chateau-margaux', scan_engine: 'ollama:modele' } }]);
    const service = new BottlesService(new SupabaseBottlesRepository(db));
    const created = await service.createBottle({ ...INPUT, scanDecision: 'confirmer', scanWineId: 'chateau-margaux', scanEngine: 'ollama:modele' }, OWNER_ID);
    expect(queries[0].call('insert')?.[0]).toMatchObject({ scan_decision: 'confirmer', scan_wine_id: 'chateau-margaux', scan_engine: 'ollama:modele' });
    expect(created).toMatchObject({ scanDecision: 'confirmer', scanWineId: 'chateau-margaux', scanEngine: 'ollama:modele' });
  });
});
