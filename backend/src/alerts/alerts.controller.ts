import { Controller, Get, Req, UseGuards } from '@nestjs/common';
import { AuthenticatedRequest, JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AlertsService } from './alerts.service';

@Controller('api/alerts')
@UseGuards(JwtAuthGuard)
export class AlertsController {
  constructor(private readonly alertsService: AlertsService) {}

  /** Alertes avancées de la cave : prix, pic de valeur, apogée (#82). */
  @Get()
  async getAlerts(@Req() req: AuthenticatedRequest) {
    return this.alertsService.getAlerts(req.user.id);
  }
}
