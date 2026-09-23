import { Module } from '@nestjs/common';
import { BottlesModule } from '../bottles/bottles.module';
import { MarketModule } from '../market/market.module';
import { InsightsController } from './insights.controller';
import { InsightsService } from './insights.service';

@Module({
  imports: [BottlesModule, MarketModule],
  controllers: [InsightsController],
  providers: [InsightsService],
  exports: [InsightsService],
})
export class InsightsModule {}
