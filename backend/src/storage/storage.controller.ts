import { Body, Controller, Get, Param, Put } from '@nestjs/common';
import { AssignCustodyDto } from './dto/assign-custody.dto';
import { StorageService } from './storage.service';

@Controller('api/storage')
export class StorageController {
  constructor(private readonly storageService: StorageService) {}

  /** Entrepôts partenaires (pro & sous douane). */
  @Get('warehouses')
  listWarehouses() {
    return this.storageService.listWarehouses();
  }

  /** Bouteilles vendables sans déplacement physique (#85). */
  @Get('sellable')
  async getSellable() {
    return this.storageService.getSellableInPlace();
  }

  /** Affecte la garde d'une bouteille (domicile / entrepôt / sous douane). */
  @Put('bottles/:id/custody')
  async assignCustody(@Param('id') id: string, @Body() dto: AssignCustodyDto) {
    return this.storageService.assignCustody(id, dto.type, dto.warehouseId);
  }
}
