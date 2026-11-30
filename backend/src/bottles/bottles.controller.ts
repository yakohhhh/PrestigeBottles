import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  Req,
  NotFoundException,
  UseGuards,
} from '@nestjs/common';
import { BottlesService, PaginatedBottles } from './bottles.service';
import { CreateBottleDto } from './dto/create-bottle.dto';
import { UpdateBottleDto } from './dto/update-bottle.dto';
import { ListBottlesQueryDto } from './dto/list-bottles-query.dto';
import { RegionHintQueryDto } from './dto/region-hint-query.dto';
import { deduceRegion } from '../market/authenticity';
import { Bottle } from '../shared/types';
import { AuthenticatedRequest, JwtAuthGuard } from '../auth/jwt-auth.guard';
import { TrackEvent } from '../metrics/track-event.decorator';

/**
 * API cave protégée : session requise (cookie ou Bearer) et cave isolée par
 * utilisateur — un utilisateur ne voit/modifie que ses bouteilles (revue PR
 * #103, point 1).
 */
@Controller('api/bottles')
@UseGuards(JwtAuthGuard)
export class BottlesController {
  constructor(private readonly bottlesService: BottlesService) {}

  @Post()
  @TrackEvent('bottles', 'create')
  async createBottle(
    @Body() createBottleDto: CreateBottleDto,
    @Req() req: AuthenticatedRequest,
  ): Promise<Bottle> {
    return this.bottlesService.createBottle(createBottleDto, req.user.id);
  }

  @Get()
  async listBottles(
    @Query() query: ListBottlesQueryDto,
    @Req() req: AuthenticatedRequest,
  ): Promise<PaginatedBottles> {
    return this.bottlesService.listBottles(query, req.user.id);
  }

  @Get('stats')
  async getCellarStats(@Req() req: AuthenticatedRequest) {
    return this.bottlesService.getCellarStats(req.user.id);
  }

  /**
   * Région déduite du référentiel pour une saisie à la main (#256) : vin,
   * domaine ou appellation reconnus ; `region: null` sinon (le membre choisit).
   */
  @Get('region-hint')
  regionHint(@Query() query: RegionHintQueryDto) {
    return deduceRegion(query.nom, query.appellation ?? '') ?? { region: null, source: null };
  }

  @Get(':id')
  async getBottleById(
    @Param('id') id: string,
    @Req() req: AuthenticatedRequest,
  ): Promise<Bottle> {
    const bottle = await this.bottlesService.getBottleById(id, req.user.id);
    if (!bottle) {
      throw new NotFoundException(`Bottle with id ${id} not found`);
    }
    return bottle;
  }

  @Put(':id')
  @TrackEvent('bottles', 'update')
  async updateBottle(
    @Param('id') id: string,
    @Body() updateBottleDto: UpdateBottleDto,
    @Req() req: AuthenticatedRequest,
  ): Promise<Bottle> {
    const updatedBottle = await this.bottlesService.updateBottle(id, updateBottleDto, req.user.id);
    if (!updatedBottle) {
      throw new NotFoundException(`Bottle with id ${id} not found`);
    }
    return updatedBottle;
  }

  @Delete(':id')
  @TrackEvent('bottles', 'delete')
  async deleteBottle(
    @Param('id') id: string,
    @Req() req: AuthenticatedRequest,
  ): Promise<{ message: string }> {
    const deleted = await this.bottlesService.deleteBottle(id, req.user.id);
    if (!deleted) {
      throw new NotFoundException(`Bottle with id ${id} not found`);
    }
    return { message: `Bottle ${id} deleted successfully` };
  }
}
