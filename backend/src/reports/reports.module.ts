import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { BottlesModule } from '../bottles/bottles.module';
import { InsightsModule } from '../insights/insights.module';
import { isFeatureEnabled } from '../common/features';
import { ReportsController } from './reports.controller';
import { ReportsService } from './reports.service';

@Module({
  imports: [AuthModule, BottlesModule, InsightsModule],
  // Gelé (#189) : routes non montées en production ; le service sert encore à l'export et à la suppression de compte.
  controllers: isFeatureEnabled('reports') ? [ReportsController] : [],
  providers: [ReportsService],
  exports: [ReportsService],
})
export class ReportsModule {}
