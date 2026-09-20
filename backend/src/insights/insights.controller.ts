import { Controller, Get, Param } from '@nestjs/common';
import { InsightsService } from './insights.service';

@Controller('api/insights')
export class InsightsController {
  constructor(private readonly insightsService: InsightsService) {}

  /** Actions recommandées au niveau cave (#81). */
  @Get('recommendations')
  async getRecommendations() {
    return this.insightsService.getCellarRecommendations();
  }

  /** Historique versionné et auditable des valorisations d'une bouteille (#72). */
  @Get('bottles/:id/valuations')
  async getValuationHistory(@Param('id') id: string) {
    return this.insightsService.getValuationHistory(id);
  }

  /** Valorisation marché + confiance + authenticité + reco d'une bouteille. */
  @Get('bottles/:id')
  async getBottleInsight(@Param('id') id: string) {
    return this.insightsService.getBottleInsight(id);
  }
}
