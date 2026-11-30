import { BadRequestException, Body, Controller, Get, Param, Put, Query, Req, UseGuards } from '@nestjs/common';
import { AuthenticatedRequest, JwtAuthGuard } from '../auth/jwt-auth.guard';
import { MarketMatchDecisionDto } from './dto/market-match-decision.dto';
import { CellarInsightsQueryDto } from './dto/cellar-insights-query.dto';
import { InsightsService, MAX_HISTORY_BOTTLES } from './insights.service';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Controller('api/insights')
@UseGuards(JwtAuthGuard)
export class InsightsController {
  constructor(private readonly insightsService: InsightsService) {}

  /** Actions recommandées au niveau cave (#81). */
  @Get('recommendations')
  async getRecommendations(@Req() req: AuthenticatedRequest) {
    return this.insightsService.getCellarRecommendations(req.user.id);
  }

  /**
   * Valorisations de toute la cave, paginées et calculées côté serveur (#257) :
   * une requête par page au lieu d'une requête par référence.
   */
  @Get('bottles')
  async getCellarInsights(@Query() query: CellarInsightsQueryDto, @Req() req: AuthenticatedRequest) {
    return this.insightsService.getCellarInsights(req.user.id, query.page, query.pageSize);
  }

  /**
   * Historiques de valorisation de plusieurs bouteilles en une requête (#257) :
   * `?ids=<uuid>,<uuid>…` (au plus 100).
   */
  @Get('valuations')
  async getValuationHistories(@Query('ids') ids: string | string[] | undefined, @Req() req: AuthenticatedRequest) {
    const list = (Array.isArray(ids) ? ids.join(',') : ids ?? '').split(',').map((id) => id.trim()).filter(Boolean);
    if (list.length > MAX_HISTORY_BOTTLES) {
      throw new BadRequestException(`Au plus ${MAX_HISTORY_BOTTLES} bouteilles par requête`);
    }
    if (list.some((id) => !UUID.test(id))) {
      throw new BadRequestException('ids doit être une liste d\'identifiants de bouteilles séparés par des virgules');
    }
    return this.insightsService.getValuationHistories(list, req.user.id);
  }

  /** Historique versionné et auditable des valorisations d'une bouteille (#72). */
  @Get('bottles/:id/valuations')
  async getValuationHistory(@Param('id') id: string, @Req() req: AuthenticatedRequest) {
    return this.insightsService.getValuationHistory(id, req.user.id);
  }

  /**
   * « C'est bien ce vin » / « Ce n'est pas ce vin » sur un rapprochement à
   * confirmer (#254) : décision enregistrée avec la bouteille.
   */
  @Put('bottles/:id/market-match')
  async decideMarketMatch(
    @Param('id') id: string,
    @Body() body: MarketMatchDecisionDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.insightsService.decideMarketMatch(id, req.user.id, body.wineVintageId, body.decision);
  }

  /** Valorisation marché + confiance + authenticité + reco d'une bouteille. */
  @Get('bottles/:id')
  async getBottleInsight(@Param('id') id: string, @Req() req: AuthenticatedRequest) {
    return this.insightsService.getBottleInsight(id, req.user.id);
  }
}
