import { Controller, Get } from '@nestjs/common';
import { AnalyticsService } from './analytics.service';

@Controller('api/analytics')
export class AnalyticsController {
  constructor(private readonly analyticsService: AnalyticsService) {}

  /** ROI, volatilité, liquidité et diversification du portefeuille (#80). */
  @Get('portfolio')
  async getPortfolio() {
    return this.analyticsService.getPortfolioAnalytics();
  }
}
