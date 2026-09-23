import { Controller, Get, Param, Req, UseGuards } from '@nestjs/common';
import { AuthenticatedRequest, JwtAuthGuard } from '../auth/jwt-auth.guard';
import { InsightsService } from './insights.service';

@Controller('api/insights')
@UseGuards(JwtAuthGuard)
export class InsightsController {
  constructor(private readonly insightsService: InsightsService) {}

  /** Actions recommandées au niveau cave (#81). */
  @Get('recommendations')
  async getRecommendations(@Req() req: AuthenticatedRequest) {
    return this.insightsService.getCellarRecommendations(req.user.id);
  }

  /** Historique versionné et auditable des valorisations d'une bouteille (#72). */
  @Get('bottles/:id/valuations')
  async getValuationHistory(@Param('id') id: string, @Req() req: AuthenticatedRequest) {
    return this.insightsService.getValuationHistory(id, req.user.id);
  }

  /** Valorisation marché + confiance + authenticité + reco d'une bouteille. */
  @Get('bottles/:id')
  async getBottleInsight(@Param('id') id: string, @Req() req: AuthenticatedRequest) {
    return this.insightsService.getBottleInsight(id, req.user.id);
  }
}
