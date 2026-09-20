import { Controller, Get } from '@nestjs/common';
import { AlertsService } from './alerts.service';

@Controller('api/alerts')
export class AlertsController {
  constructor(private readonly alertsService: AlertsService) {}

  /** Alertes avancées de la cave : prix, pic de valeur, apogée (#82). */
  @Get()
  async getAlerts() {
    return this.alertsService.getAlerts();
  }
}
