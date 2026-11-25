import { Body, Controller, Get, HttpCode, Inject, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import type {
  BottleMarketLookup,
  AuctionResult,
  BarcodeLookupResult,
  ImportResult,
  MarketOverview,
  MarketSourceStatus,
  MarketWine,
  MarketWineDetail,
  Paginated,
  SyncRunSummary,
  WineProfile,
} from './contract';
import type { MarketDataServices } from './create-services';
import { BottleLookupDto } from './dto/bottle-lookup.dto';
import { ImportRequestDto, TriggerSyncDto } from './dto/market-admin.dto';
import { ListAuctionsQueryDto, ListMarketWinesQueryDto, ListSyncRunsQueryDto } from './dto/market-query.dto';
import { toWineProfileRequest, WineProfileQueryDto } from './dto/wine-profile.dto';
import { MARKET_DATA_SERVICES } from './market-data.tokens';
import { publicSourceStatus } from './market-query.service';

/**
 * Données de marché (contrat `market-data/contract.ts`) : lecture publique,
 * synchronisation et import réservés aux administrateurs. Mêmes services que
 * le backend embarqué (`lib/server/market-routes.ts`).
 */
@Controller('api/market')
export class MarketController {
  constructor(@Inject(MARKET_DATA_SERVICES) private readonly services: MarketDataServices) {}

  @Get('overview')
  async overview(): Promise<MarketOverview> {
    const overview = await this.services.query.overview();
    return { ...overview, sources: overview.sources.map(publicSourceStatus) };
  }

  @Get('wines')
  listWines(@Query() query: ListMarketWinesQueryDto): Promise<Paginated<MarketWine>> {
    return this.services.query.listWines(query);
  }

  @Get('wines/:wineVintageId')
  wineDetail(@Param('wineVintageId', new ParseUUIDPipe()) wineVintageId: string): Promise<MarketWineDetail> {
    return this.services.query.wineDetail(wineVintageId);
  }

  @Get('auctions')
  auctions(@Query() query: ListAuctionsQueryDto): Promise<Paginated<AuctionResult>> {
    return this.services.query.auctions(query);
  }

  @Get('sources')
  async sources(): Promise<MarketSourceStatus[]> {
    return (await this.services.query.sources()).map(publicSourceStatus);
  }

  /** Administration : sources avec le message d'erreur complet (#253). */
  @Get('sources/details')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  sourceDetails(): Promise<MarketSourceStatus[]> {
    return this.services.query.sources();
  }

  /** Ventes et prix connus pour une bouteille de cave (session requise : appels sortants). */
  @Post('lookup')
  @HttpCode(200)
  @UseGuards(JwtAuthGuard)
  lookup(@Body() body: BottleLookupDto): Promise<BottleMarketLookup> {
    return this.services.lookup.lookup(body);
  }

  /**
   * Fiche du vin (grapeminds) pour une bouteille de cave : session requise et
   * 10 appels / minute, chaque consultation coûtant du quota grapeminds.
   * `lang` (fr, en, es, de, it, pt ; `fr` par défaut) : langue de l'utilisateur.
   */
  @Get('wine-profile')
  @UseGuards(JwtAuthGuard)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  wineProfile(@Query() query: WineProfileQueryDto): Promise<WineProfile> {
    return this.services.profile.profile(toWineProfileRequest(query));
  }

  @Get('barcode/:code')
  barcode(@Param('code') code: string): Promise<BarcodeLookupResult> {
    return this.services.barcode.lookupBarcode(code);
  }

  @Get('sync-runs')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  syncRuns(@Query() query: ListSyncRunsQueryDto): Promise<SyncRunSummary[]> {
    return this.services.query.syncRuns(query);
  }

  @Post('sync')
  @HttpCode(200)
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  sync(@Body() body: TriggerSyncDto): Promise<SyncRunSummary[]> {
    return body.sourceId ? this.services.sync.run(body.sourceId, 'admin') : this.services.sync.runDue({ triggeredBy: 'admin' });
  }

  @Post('import')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  import(@Body() body: ImportRequestDto): Promise<ImportResult> {
    return this.services.sync.importFile(body);
  }
}
