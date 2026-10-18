import { Body, Controller, Get, Param, Post, Req, UseGuards } from '@nestjs/common';
import { AuthenticatedRequest, JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { ReviewReportDto } from './dto/review-report.dto';
import { ReportsService } from './reports.service';

@Controller('api/reports')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Post()
  async createReport(@Req() req: AuthenticatedRequest) {
    return this.reportsService.createReport(req.user);
  }

  @Get()
  async listReports(@Req() req: AuthenticatedRequest) {
    return this.reportsService.listReports(req.user);
  }

  @Get(':id')
  async getReport(@Param('id') id: string, @Req() req: AuthenticatedRequest) {
    const report = await this.reportsService.getReport(id, req.user);
    return {
      ...report,
      signatureValid: report.review ? this.reportsService.verifySignature(report) : null,
    };
  }

  /** Contre-signature : réservée aux experts accrédités (rôle admin). */
  @Post(':id/certify')
  @Roles('admin')
  async certify(
    @Param('id') id: string,
    @Body() dto: ReviewReportDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.reportsService.review(id, req.user, 'certifie', dto.accreditation, dto.comment);
  }

  @Post(':id/reject')
  @Roles('admin')
  async reject(
    @Param('id') id: string,
    @Body() dto: ReviewReportDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.reportsService.review(id, req.user, 'rejete', dto.accreditation, dto.comment);
  }
}
