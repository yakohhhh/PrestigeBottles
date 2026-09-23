import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { BottlesModule } from '../bottles/bottles.module';
import { InsightsModule } from '../insights/insights.module';
import { ReportsModule } from '../reports/reports.module';
import { AiController } from './ai.controller';
import { NlQueryService } from './nl-query.service';
import { SuccessionNarrativeService } from './succession-narrative.service';

@Module({
  imports: [AuthModule, BottlesModule, InsightsModule, ReportsModule],
  controllers: [AiController],
  providers: [NlQueryService, SuccessionNarrativeService],
})
export class AiModule {}
