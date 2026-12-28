import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { describe, expect, it } from 'vitest';
import { CreateBottleDto } from './create-bottle.dto';
import { ListBottlesQueryDto } from './list-bottles-query.dto';
import { UpdateBottleDto } from './update-bottle.dto';

const VALID_PAYLOAD = {
  nom: 'Chateau Test',
  appellation: 'Test AOC',
  region: 'Bordeaux',
  millesime: '2018',
  quantite: 2,
  valeurUnitaire: 120,
  confiance: 85,
  liquidite: 70,
  tendance12m: 4.2,
};

async function validationErrors(dto: object): Promise<string[]> {
  const errors = await validate(dto);
  return errors.map((e) => e.property);
}

describe('CreateBottleDto (validation des entrées #64)', () => {
  it('accepte un payload valide', async () => {
    const dto = plainToInstance(CreateBottleDto, VALID_PAYLOAD);
    expect(await validate(dto)).toHaveLength(0);
  });

  it('rejette un payload vide (tous les champs requis)', async () => {
    const dto = plainToInstance(CreateBottleDto, {});
    const properties = await validationErrors(dto);
    expect(properties).toEqual(
      expect.arrayContaining(['nom', 'appellation', 'region', 'millesime', 'quantite', 'valeurUnitaire']),
    );
  });

  it('rejette une région hors liste', async () => {
    const dto = plainToInstance(CreateBottleDto, { ...VALID_PAYLOAD, region: 'Mordor' });
    expect(await validationErrors(dto)).toContain('region');
  });

  it('rejette un millésime invalide', async () => {
    for (const millesime of ['20', 'abcd', '19999', '']) {
      const dto = plainToInstance(CreateBottleDto, { ...VALID_PAYLOAD, millesime });
      expect(await validationErrors(dto)).toContain('millesime');
    }
    const nv = plainToInstance(CreateBottleDto, { ...VALID_PAYLOAD, millesime: 'NV' });
    expect(await validate(nv)).toHaveLength(0);
  });

  it('rejette quantité nulle, négative ou non entière', async () => {
    for (const quantite of [0, -3, 1.5, 'beaucoup']) {
      const dto = plainToInstance(CreateBottleDto, { ...VALID_PAYLOAD, quantite });
      expect(await validationErrors(dto)).toContain('quantite');
    }
  });

  it('rejette une confiance hors bornes [0, 100]', async () => {
    for (const confiance of [-1, 101]) {
      const dto = plainToInstance(CreateBottleDto, { ...VALID_PAYLOAD, confiance });
      expect(await validationErrors(dto)).toContain('confiance');
    }
  });

  it('rejette une couleur hors liste mais accepte les couleurs valides', async () => {
    const bad = plainToInstance(CreateBottleDto, { ...VALID_PAYLOAD, color: 'Violet' });
    expect(await validationErrors(bad)).toContain('color');

    const good = plainToInstance(CreateBottleDto, { ...VALID_PAYLOAD, color: 'Rouge' });
    expect(await validate(good)).toHaveLength(0);
  });
});

describe('UpdateBottleDto', () => {
  it('accepte un payload partiel valide', async () => {
    const dto = plainToInstance(UpdateBottleDto, { quantite: 4 });
    expect(await validate(dto)).toHaveLength(0);
  });

  it('valide quand même les champs fournis', async () => {
    const dto = plainToInstance(UpdateBottleDto, { region: 'Mordor' });
    expect(await validationErrors(dto)).toContain('region');
  });
});

describe('ListBottlesQueryDto (filtres/pagination #26)', () => {
  it('transforme et accepte des query params valides', async () => {
    const dto = plainToInstance(ListBottlesQueryDto, {
      page: '2',
      pageSize: '10',
      region: 'Champagne',
      priceMin: '100',
      sortBy: 'valeurUnitaire',
      sortOrder: 'asc',
    });
    expect(await validate(dto)).toHaveLength(0);
    expect(dto.page).toBe(2);
    expect(dto.priceMin).toBe(100);
  });

  it('rejette une page invalide et un pageSize trop grand', async () => {
    const badPage = plainToInstance(ListBottlesQueryDto, { page: '0' });
    expect(await validationErrors(badPage)).toContain('page');

    const bigPageSize = plainToInstance(ListBottlesQueryDto, { pageSize: '5000' });
    expect(await validationErrors(bigPageSize)).toContain('pageSize');
  });

  it('rejette un champ de tri inconnu', async () => {
    const dto = plainToInstance(ListBottlesQueryDto, { sortBy: 'password' });
    expect(await validationErrors(dto)).toContain('sortBy');
  });
});

describe('trace du scan (#209)', () => {
  const SCAN = {
    scanDecision: "s'abstenir",
    scanDecisionReason: 'Aucun vin ni producteur identifiable (mentions légales seulement) : saisissez la bouteille.',
    scanWineId: 'vega-sicilia-unico',
    scanEngine: 'ollama:modele-test',
    scanCorrected: false,
  };

  it('accepte les champs du scan à la création', async () => {
    expect(await validate(plainToInstance(CreateBottleDto, { ...VALID_PAYLOAD, ...SCAN }))).toHaveLength(0);
    expect(await validate(plainToInstance(CreateBottleDto, { ...VALID_PAYLOAD, scanEngine: 'tesseract', scanDecision: 'confirmer' }))).toHaveLength(0);
    expect(await validate(plainToInstance(CreateBottleDto, { ...VALID_PAYLOAD, scanEngine: 'ppocr', scanDecision: 'confirmer' }))).toHaveLength(0);
  });

  it.each([
    ['scanDecision', 'peut-etre'],
    ['scanDecisionReason', 'x'.repeat(501)],
    ['scanWineId', 'Vega Sicilia'],
    ['scanEngine', 'kimi'],
    ['scanCorrected', 'oui'],
  ])('rejette %s invalide', async (field, value) => {
    expect(await validationErrors(plainToInstance(CreateBottleDto, { ...VALID_PAYLOAD, [field]: value }))).toContain(field);
  });

  it('la modification ne réécrit jamais la trace du scan', async () => {
    const dto = plainToInstance(UpdateBottleDto, { quantite: 3, ...SCAN });
    const errors = await validate(dto, { whitelist: true, forbidNonWhitelisted: true });
    expect(errors.map((e) => e.property).sort()).toEqual(Object.keys(SCAN).sort());
  });
});
