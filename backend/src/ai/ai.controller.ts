import { Body, Controller, Get, HttpCode, Param, Post, Req, UseGuards } from '@nestjs/common';
import { apiError } from '../common/api-errors';
import { isFeatureEnabled } from '../common/features';
import { Throttle } from '@nestjs/throttler';
import { AuthenticatedRequest, JwtAuthGuard } from '../auth/jwt-auth.guard';
import { ReportsService } from '../reports/reports.service';
import { NlQueryDto } from './dto/nl-query.dto';
import { NlQueryService } from './nl-query.service';
import { SuccessionNarrativeService } from './succession-narrative.service';
import { TrackEvent } from '../metrics/track-event.decorator';
import { limitShared } from '../common/shared-rate-limit';

@Controller('api/ai')
@UseGuards(JwtAuthGuard)
export class AiController {
  constructor(
    private readonly nlQueryService: NlQueryService,
    private readonly narrativeService: SuccessionNarrativeService,
    private readonly reportsService: ReportsService,
  ) {}

  /** Requête en langage naturel sur la cave (#88). */
  @Post('query')
  @TrackEvent('ai', 'nl_query')
  @HttpCode(200)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  async query(@Body() dto: NlQueryDto, @Req() req: AuthenticatedRequest) {
    // Module gelé (#210).
    if (!isFeatureEnabled('aiQuery')) throw apiError('route-introuvable', { methode: 'POST', chemin: '/api/ai/query' });
    await limitShared('ai/query', req.user.id);
    return this.nlQueryService.execute(dto.question, req.user.id);
  }

  /** Récit de succession généré depuis un rapport de valorisation (#88/#78). */
  @Get('reports/:id/succession-narrative')
  @TrackEvent('ai', 'succession_narrative')
  async getSuccessionNarrative(@Param('id') id: string, @Req() req: AuthenticatedRequest) {
    // Gelé avec les rapports (#189).
    if (!isFeatureEnabled('reports')) throw apiError('route-introuvable', { methode: 'GET', chemin: `/api/ai/reports/${id}/succession-narrative` });
    const report = await this.reportsService.getReport(id, req.user);
    return this.narrativeService.generate(report);
  }
}
