import { Body, Controller, Get, HttpCode, Param, Post, Req, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AuthenticatedRequest, JwtAuthGuard } from '../auth/jwt-auth.guard';
import { ReportsService } from '../reports/reports.service';
import { NlQueryDto } from './dto/nl-query.dto';
import { NlQueryService } from './nl-query.service';
import { SuccessionNarrativeService } from './succession-narrative.service';
import { TrackEvent } from '../metrics/track-event.decorator';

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
    return this.nlQueryService.execute(dto.question, req.user.id);
  }

  /** Récit de succession généré depuis un rapport de valorisation (#88/#78). */
  @Get('reports/:id/succession-narrative')
  @TrackEvent('ai', 'succession_narrative')
  async getSuccessionNarrative(@Param('id') id: string, @Req() req: AuthenticatedRequest) {
    const report = await this.reportsService.getReport(id, req.user);
    return this.narrativeService.generate(report);
  }
}
