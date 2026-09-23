import { Module } from '@nestjs/common';
import { BottlesModule } from '../bottles/bottles.module';
import { MarketModule } from '../market/market.module';
import { AlertsController } from './alerts.controller';
import { AlertsService } from './alerts.service';

@Module({
  imports: [BottlesModule, MarketModule],
  controllers: [AlertsController],
  providers: [AlertsService],
})
export class AlertsModule {}
