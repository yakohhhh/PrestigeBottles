import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  NotFoundException,
} from '@nestjs/common';
import { BottlesService, PaginatedBottles } from './bottles.service';
import { CreateBottleDto } from './dto/create-bottle.dto';
import { UpdateBottleDto } from './dto/update-bottle.dto';
import { ListBottlesQueryDto } from './dto/list-bottles-query.dto';
import { Bottle } from '../shared/types';

@Controller('api/bottles')
export class BottlesController {
  constructor(private readonly bottlesService: BottlesService) {}

  @Post()
  async createBottle(@Body() createBottleDto: CreateBottleDto): Promise<Bottle> {
    return this.bottlesService.createBottle(createBottleDto);
  }

  @Get()
  async listBottles(@Query() query: ListBottlesQueryDto): Promise<PaginatedBottles> {
    return this.bottlesService.listBottles(query);
  }

  @Get('stats')
  async getCellarStats() {
    return this.bottlesService.getCellarStats();
  }

  @Get(':id')
  async getBottleById(@Param('id') id: string): Promise<Bottle> {
    const bottle = await this.bottlesService.getBottleById(id);
    if (!bottle) {
      throw new NotFoundException(`Bottle with id ${id} not found`);
    }
    return bottle;
  }

  @Put(':id')
  async updateBottle(
    @Param('id') id: string,
    @Body() updateBottleDto: UpdateBottleDto,
  ): Promise<Bottle> {
    const updatedBottle = await this.bottlesService.updateBottle(
      id,
      updateBottleDto,
    );
    if (!updatedBottle) {
      throw new NotFoundException(`Bottle with id ${id} not found`);
    }
    return updatedBottle;
  }

  @Delete(':id')
  async deleteBottle(@Param('id') id: string): Promise<{ message: string }> {
    const deleted = await this.bottlesService.deleteBottle(id);
    if (!deleted) {
      throw new NotFoundException(`Bottle with id ${id} not found`);
    }
    return { message: `Bottle ${id} deleted successfully` };
  }
}
