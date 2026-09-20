import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { BottlesModule } from '../bottles/bottles.module';
import { InsightsModule } from '../insights/insights.module';
import { ReportsController } from './reports.controller';
import { ReportsService } from './reports.service';

@Module({
  imports: [AuthModule, BottlesModule, InsightsModule],
  controllers: [ReportsController],
  providers: [ReportsService],
  exports: [ReportsService],
})
export class ReportsModule {}
