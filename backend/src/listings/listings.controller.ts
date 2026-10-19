import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthenticatedRequest, JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { TrackEvent } from '../metrics/track-event.decorator';
import { CreateListingDto } from './dto/create-listing.dto';
import { ListListingsQueryDto } from './dto/list-listings-query.dto';
import { MarkSoldDto } from './dto/mark-sold.dto';
import { UpdateListingDto } from './dto/update-listing.dto';
import { MarketplaceListing, PaginatedListings, PublicListing } from './listing.types';
import { ListingsService } from './listings.service';
import { OptionalJwtAuthGuard } from './optional-jwt-auth.guard';

/**
 * Annonces de revente entre membres : lecture publique des annonces en
 * ligne, gestion par le vendeur, vente conclue enregistrée par un administrateur.
 */
@Controller('api/listings')
export class ListingsController {
  constructor(private readonly listingsService: ListingsService) {}

  @Get()
  listPublic(@Query() query: ListListingsQueryDto): Promise<PaginatedListings<PublicListing>> {
    return this.listingsService.listPublic(query);
  }

  /** Déclarée avant `:id` : sinon « mine » serait lu comme un identifiant. */
  @Get('mine')
  @UseGuards(JwtAuthGuard)
  listMine(@Query() query: ListListingsQueryDto, @Req() req: AuthenticatedRequest): Promise<PaginatedListings> {
    return this.listingsService.listMine(query, req.user.id);
  }

  @Get(':id')
  @UseGuards(OptionalJwtAuthGuard)
  getListing(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Req() req: Partial<AuthenticatedRequest>,
  ): Promise<PublicListing | MarketplaceListing> {
    return this.listingsService.getListing(id, req.user);
  }

  @Post()
  @UseGuards(JwtAuthGuard)
  @TrackEvent('listings', 'create')
  createListing(@Body() body: CreateListingDto, @Req() req: AuthenticatedRequest): Promise<MarketplaceListing> {
    return this.listingsService.createListing(body, req.user.id);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard)
  @TrackEvent('listings', 'update')
  updateListing(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: UpdateListingDto,
    @Req() req: AuthenticatedRequest,
  ): Promise<MarketplaceListing> {
    return this.listingsService.updateListing(id, body, req.user.id);
  }

  @Delete(':id')
  @HttpCode(200)
  @UseGuards(JwtAuthGuard)
  @TrackEvent('listings', 'delete')
  async deleteListing(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Req() req: AuthenticatedRequest,
  ): Promise<{ message: string }> {
    await this.listingsService.deleteListing(id, req.user.id);
    return { message: `Listing ${id} deleted successfully` };
  }

  @Post(':id/mark-sold')
  @HttpCode(200)
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  @TrackEvent('listings', 'mark-sold')
  markSold(@Param('id', new ParseUUIDPipe()) id: string, @Body() body: MarkSoldDto): Promise<MarketplaceListing> {
    return this.listingsService.markSold(id, body.soldPriceEur);
  }
}
