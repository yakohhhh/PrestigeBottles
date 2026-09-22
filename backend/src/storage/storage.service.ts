import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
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
      throw new NotFoundException(`Entrepôt ${id} inconnu`);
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
      throw new NotFoundException(`Bottle with id ${bottleId} not found`);
    }

    let custody: BottleCustody;
    if (type === 'domicile') {
      if (warehouseId) {
        throw new BadRequestException('warehouseId n\'a pas de sens pour une garde à domicile');
      }
      custody = {
        type,
        since: new Date().toISOString(),
        sellableInPlace: false,
        bondedStorage: false,
      };
    } else {
      if (!warehouseId) {
        throw new BadRequestException(`warehouseId est requis pour une garde "${type}"`);
      }
      const warehouse = this.getWarehouse(warehouseId);
      if (warehouse.type !== type) {
        throw new BadRequestException(
          `L'entrepôt ${warehouse.name} est de type "${warehouse.type}", pas "${type}"`,
        );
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
