import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { describe, expect, it } from 'vitest';
import { deduceRegion, checkAuthenticity } from '../market/authenticity';
import { BOTTLE_FORMATS } from '../market/market-source.interface';
import { valuationForFormat } from '../market/match-status';
import { valuationFromComparables } from '../market/market-valuation.service';
import { BOTTLE_FORMAT_CODES, MAX_BOTTLE_QUANTITY } from '../shared/types';
import { BottlesService } from './bottles.service';
import { CreateBottleDto } from './dto/create-bottle.dto';
import { UpdateBottleDto } from './dto/update-bottle.dto';

/**
 * #256 : saisie à la main (après un scan raté ou sans photo) et modification
 * d'une bouteille.
 */

const OWNER = 'membre-256';
const BASE = { nom: 'Château Test', appellation: 'Test', region: 'Bordeaux', millesime: '2015', quantite: 2, valeurUnitaire: 100, confiance: 0, liquidite: 0, tendance12m: 0 };

async function errorsOf(cls: typeof CreateBottleDto | typeof UpdateBottleDto, payload: object): Promise<string[]> {
  return (await validate(plainToInstance(cls, payload))).map((error) => error.property);
}

describe('région déduite du référentiel, jamais « Autre » par défaut', () => {
  it.each([
    ['Vega Sicilia Único', '', 'RiberaDelDuero', 'vin'],
    ['Château Lafite Rothschild', '', 'Bordeaux', 'vin'],
    ['Mon petit vin', 'Pauillac', 'Bordeaux', 'appellation'],
    ['Pauillac', '', 'Bordeaux', 'appellation'],
    ['Cuvée maison', 'DO Toro', 'Toro', 'appellation'],
  ] as const)('« %s » / « %s » → %s (%s)', (nom, appellation, region, source) => {
    expect(deduceRegion(nom, appellation)).toEqual({ region, source });
  });

  it('rien de reconnu : aucune région proposée (le membre choisit)', () => {
    expect(deduceRegion('Cuvée inconnue du jardin', '')).toBeNull();
  });

  it('la région déduite ne déclenche jamais « région incohérente »', () => {
    const deduced = deduceRegion('Vega Sicilia Único')!;
    const flags = checkAuthenticity({ ...BASE, nom: 'Vega Sicilia Único', appellation: '', region: deduced.region, millesime: '2010' }).flags;
    expect(flags.map((flag) => flag.code)).not.toContain('region-incoherente');
    // Contre-exemple du ticket : « Autre » imposé rendait la bouteille suspecte.
    const forced = checkAuthenticity({ ...BASE, nom: 'Vega Sicilia Único', appellation: '', region: 'Autre', millesime: '2010' }).flags;
    expect(forced.map((flag) => flag.code)).toContain('region-incoherente');
  });
});

describe('limites alignées client / serveur', () => {
  it(`quantité de 1 à ${MAX_BOTTLE_QUANTITY}, en création comme en modification`, async () => {
    expect(await errorsOf(CreateBottleDto, { ...BASE, quantite: MAX_BOTTLE_QUANTITY })).toEqual([]);
    expect(await errorsOf(CreateBottleDto, { ...BASE, quantite: MAX_BOTTLE_QUANTITY + 1 })).toContain('quantite');
    expect(await errorsOf(CreateBottleDto, { ...BASE, quantite: 20_000 })).toContain('quantite');
    expect(await errorsOf(UpdateBottleDto, { quantite: 5_000 })).toContain('quantite');
  });

  it('format parmi ceux du moteur de cote, emplacement de 120 caractères au plus', async () => {
    expect([...BOTTLE_FORMAT_CODES].sort()).toEqual(Object.keys(BOTTLE_FORMATS).sort());
    expect(await errorsOf(UpdateBottleDto, { format: 'magnum', emplacement: 'Cave, casier B3' })).toEqual([]);
    expect(await errorsOf(UpdateBottleDto, { format: 'tonneau' })).toContain('format');
    expect(await errorsOf(UpdateBottleDto, { emplacement: 'x'.repeat(121) })).toContain('emplacement');
  });
});

describe('modifier une bouteille', () => {
  it("fusion partielle de l'état : modifier une information ne supprime pas les autres", async () => {
    const service = new BottlesService();
    const bottle = await service.createBottle(
      { ...BASE, region: 'Bordeaux', condition: { ullage: 'haute-epaule', labelCondition: 'bonne', storageHistory: 'cave-professionnelle' } },
      OWNER,
    );
    const dto = plainToInstance(UpdateBottleDto, { condition: { labelCondition: 'abimee' } });
    const updated = await service.updateBottle(bottle.id, dto, OWNER);
    expect(updated?.condition).toEqual({ ullage: 'haute-epaule', labelCondition: 'abimee', storageHistory: 'cave-professionnelle' });
  });

  it('nom, millésime, quantité, format et emplacement modifiables ; emplacement vide effacé', async () => {
    const service = new BottlesService();
    const bottle = await service.createBottle({ ...BASE, region: 'Bordeaux', emplacement: '  Cave A  ' }, OWNER);
    expect(bottle.emplacement).toBe('Cave A');
    const updated = await service.updateBottle(bottle.id, { nom: 'Château Autre', millesime: '2016', quantite: 3, format: 'magnum' }, OWNER);
    expect(updated).toMatchObject({ nom: 'Château Autre', millesime: '2016', quantite: 3, format: 'magnum', emplacement: 'Cave A' });
    expect(await errorsOf(UpdateBottleDto, { emplacement: '' })).toEqual([]);
    const cleared = await service.updateBottle(bottle.id, { emplacement: '' }, OWNER);
    expect(cleared?.emplacement).toBeUndefined();
    // Retour à 75 cl : « bouteille » efface le format enregistré.
    expect(cleared?.format).toBe('magnum');
    const standard = await service.updateBottle(bottle.id, { format: 'bouteille' }, OWNER);
    expect(standard?.format).toBeUndefined();
    expect(await service.updateBottle('inconnue', { condition: { owc: true } }, OWNER)).toBeNull();
  });
});

describe('format et cote', () => {
  it('un magnum vaut deux fois la cote 75 cl ; une 75 cl est inchangée', () => {
    const asOf = new Date('2026-11-24T00:00:00Z');
    const sales = [900, 920, 940].map((priceEur, i) => ({
      source: 'test',
      wine: 'chateau test',
      millesime: '2015',
      priceEur,
      saleDate: `2026-0${i + 1}-15`,
      format: 'bouteille' as const,
      venue: `Maison ${i}`,
      saleName: `Vente ${i}`,
    }));
    const valuation = valuationFromComparables(sales, { asOf });
    expect(valuation.estimatedMid).not.toBeNull();
    expect(valuationForFormat(valuation, undefined)).toBe(valuation);
    expect(valuationForFormat(valuation, 'bouteille')).toBe(valuation);
    expect(valuationForFormat(valuation, 'magnum')).toMatchObject({
      estimatedLow: valuation.estimatedLow! * 2,
      estimatedMid: valuation.estimatedMid! * 2,
      estimatedHigh: valuation.estimatedHigh! * 2,
    });
  });
});
