import { Body, Controller, Get, Param, Put, Req, UseGuards } from '@nestjs/common';
import { AuthenticatedRequest, JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AssignCustodyDto } from './dto/assign-custody.dto';
import { StorageService } from './storage.service';

@Controller('api/storage')
@UseGuards(JwtAuthGuard)
export class StorageController {
  constructor(private readonly storageService: StorageService) {}

  /** Entrepôts partenaires (pro & sous douane). */
  @Get('warehouses')
  listWarehouses() {
    return this.storageService.listWarehouses();
  }

  /** Bouteilles vendables sans déplacement physique (#85). */
  @Get('sellable')
  async getSellable(@Req() req: AuthenticatedRequest) {
    return this.storageService.getSellableInPlace(req.user.id);
  }

  /** Affecte la garde d'une bouteille (domicile / entrepôt / sous douane). */
  @Put('bottles/:id/custody')
  async assignCustody(
    @Param('id') id: string,
    @Body() dto: AssignCustodyDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.storageService.assignCustody(id, dto.type, dto.warehouseId, req.user.id);
  }
}
