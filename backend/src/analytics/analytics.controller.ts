import { Controller, Get, Req, UseGuards } from '@nestjs/common';
import { AuthenticatedRequest, JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AnalyticsService } from './analytics.service';

@Controller('api/analytics')
@UseGuards(JwtAuthGuard)
export class AnalyticsController {
  constructor(private readonly analyticsService: AnalyticsService) {}

  /** ROI, volatilité, liquidité et diversification du portefeuille (#80). */
  @Get('portfolio')
  async getPortfolio(@Req() req: AuthenticatedRequest) {
    return this.analyticsService.getPortfolioAnalytics(req.user.id);
  }
}
