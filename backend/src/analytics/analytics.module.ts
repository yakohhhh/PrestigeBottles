import { Module } from '@nestjs/common';
import { BottlesModule } from '../bottles/bottles.module';
import { MarketModule } from '../market/market.module';
import { AnalyticsController } from './analytics.controller';
import { AnalyticsService } from './analytics.service';

@Module({
  imports: [BottlesModule, MarketModule],
  controllers: [AnalyticsController],
  providers: [AnalyticsService],
  exports: [AnalyticsService],
})
export class AnalyticsModule {}
