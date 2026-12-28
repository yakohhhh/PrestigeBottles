import { Injectable } from '@nestjs/common';
import { apiError } from '../common/api-errors';
import { BottlesService } from '../bottles/bottles.service';
import { Bottle, BottleCustody, CustodyType } from '../shared/types';
import { WAREHOUSES, Warehouse } from './warehouses.data';

/**
 * Stockage professionnel / sous douane (#85) : une bouteille confiée à un
 * entrepôt partenaire devient vendable sans déplacement physique ; le régime
 * sous douane suspend droits et TVA jusqu'à la sortie.
 */
@Injectable()
export class StorageService {
  constructor(private readonly bottlesService: BottlesService) {}

  listWarehouses(): Warehouse[] {
    return WAREHOUSES;
  }

  getWarehouse(id: string): Warehouse {
    const warehouse = WAREHOUSES.find((w) => w.id === id);
    if (!warehouse) {
      throw apiError('entrepot-inconnu', { entrepot: id });
    }
    return warehouse;
  }

  async assignCustody(
    bottleId: string,
    type: CustodyType,
    warehouseId: string | undefined,
    ownerId: string,
  ): Promise<Bottle> {
    const bottle = await this.bottlesService.getBottleById(bottleId, ownerId);
    if (!bottle) {
      throw apiError('bouteille-introuvable');
    }

    let custody: BottleCustody;
    if (type === 'domicile') {
      if (warehouseId) {
        throw apiError('garde-domicile-avec-entrepot');
      }
      custody = {
        type,
        since: new Date().toISOString(),
        sellableInPlace: false,
        bondedStorage: false,
      };
    } else {
      if (!warehouseId) {
        throw apiError('garde-entrepot-requis', { type });
      }
      const warehouse = this.getWarehouse(warehouseId);
      if (warehouse.type !== type) {
        throw apiError('garde-type-different', { entrepot: warehouse.name, typeEntrepot: warehouse.type, type });
      }
      custody = {
        type,
        warehouseId: warehouse.id,
        warehouseName: warehouse.name,
        since: new Date().toISOString(),
        sellableInPlace: true,
        bondedStorage: type === 'sous-douane',
      };
    }

    const updated = await this.bottlesService.setCustody(bottleId, custody, ownerId);
    return updated!;
  }

  /** Bouteilles vendables sans déplacement (déjà en entrepôt contrôlé). */
  async getSellableInPlace(ownerId: string): Promise<Bottle[]> {
    const bottles = await this.bottlesService.getAllBottles(ownerId);
    return bottles.filter((b) => b.custody?.sellableInPlace);
  }
}
