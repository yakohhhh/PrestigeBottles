import { BadRequestException, NotFoundException } from '@nestjs/common';
import { DEV_DEMO_USER_ID } from '../auth/constants';
import { describe, expect, it } from 'vitest';
import { BottlesService } from '../bottles/bottles.service';
import { StorageService } from './storage.service';

async function makeService() {
  const bottles = new BottlesService();
  const [first] = await bottles.getAllBottles(DEV_DEMO_USER_ID);
  return { storage: new StorageService(bottles), bottles, bottle: first };
}

describe('StorageService (#85)', () => {
  it('liste les entrepôts partenaires (pro et sous douane)', async () => {
    const { storage } = await makeService();
    const warehouses = storage.listWarehouses();

    expect(warehouses.length).toBeGreaterThanOrEqual(2);
    expect(warehouses.some((w) => w.type === 'entrepot-pro')).toBe(true);
    expect(warehouses.some((w) => w.type === 'sous-douane')).toBe(true);
    for (const warehouse of warehouses) {
      expect(warehouse.conditions).toBeTruthy();
      expect(warehouse.annualFeePerBottleEur).toBeGreaterThan(0);
    }
  });

  it('affecte une bouteille à un entrepôt pro : vendable sans déplacement', async () => {
    const { storage, bottle } = await makeService();
    const updated = await storage.assignCustody(bottle.id, 'entrepot-pro', 'wh-bordeaux-pro', DEV_DEMO_USER_ID);

    expect(updated.custody).toMatchObject({
      type: 'entrepot-pro',
      warehouseId: 'wh-bordeaux-pro',
      warehouseName: 'Prestige Cellar Bordeaux',
      sellableInPlace: true,
      bondedStorage: false,
    });
  });

  it('le régime sous douane suspend droits et TVA (bondedStorage)', async () => {
    const { storage, bottle } = await makeService();
    const updated = await storage.assignCustody(bottle.id, 'sous-douane', 'wh-geneve-douane', DEV_DEMO_USER_ID);

    expect(updated.custody!.bondedStorage).toBe(true);
    expect(updated.custody!.sellableInPlace).toBe(true);
  });

  it('le retour à domicile retire la vente sans déplacement', async () => {
    const { storage, bottle } = await makeService();
    await storage.assignCustody(bottle.id, 'entrepot-pro', 'wh-beaune-pro', DEV_DEMO_USER_ID);
    const home = await storage.assignCustody(bottle.id, 'domicile', undefined, DEV_DEMO_USER_ID);

    expect(home.custody).toMatchObject({ type: 'domicile', sellableInPlace: false, bondedStorage: false });
  });

  it('filtre les bouteilles vendables sans déplacement', async () => {
    const { storage, bottles, bottle } = await makeService();
    await storage.assignCustody(bottle.id, 'sous-douane', 'wh-le-havre-douane', DEV_DEMO_USER_ID);

    const sellable = await storage.getSellableInPlace(DEV_DEMO_USER_ID);
    expect(sellable.map((b) => b.id)).toEqual([bottle.id]);
    expect((await bottles.getAllBottles(DEV_DEMO_USER_ID)).length).toBeGreaterThan(1);
  });

  it('rejette les affectations incohérentes', async () => {
    const { storage, bottle } = await makeService();

    await expect(storage.assignCustody(bottle.id, 'entrepot-pro', undefined, DEV_DEMO_USER_ID)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(storage.assignCustody(bottle.id, 'domicile', 'wh-bordeaux-pro', DEV_DEMO_USER_ID)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    // Type d'entrepôt incompatible avec le régime demandé.
    await expect(
      storage.assignCustody(bottle.id, 'sous-douane', 'wh-bordeaux-pro', DEV_DEMO_USER_ID),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      storage.assignCustody('missing', 'entrepot-pro', 'wh-bordeaux-pro', DEV_DEMO_USER_ID),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(
      storage.assignCustody(bottle.id, 'entrepot-pro', 'wh-inconnu', DEV_DEMO_USER_ID),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});
