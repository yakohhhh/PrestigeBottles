import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { OcrModule } from './ocr/ocr.module';
import { BottlesModule } from './bottles/bottles.module';
import { ScanAndAddModule } from './scan-and-add/scan-and-add.module';
import { HealthModule } from './health/health.module';
import { AuthModule } from './auth/auth.module';
import { AdminModule } from './admin/admin.module';
import { MarketModule } from './market/market.module';
import { InsightsModule } from './insights/insights.module';
import { ReportsModule } from './reports/reports.module';

@Module({
  imports: [
    // Rate limiting global : 100 requêtes / minute / IP (les routes auth ont
    // des limites renforcées via @Throttle). Renvoie 429 + Retry-After.
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 100 }]),
    OcrModule,
    BottlesModule,
    ScanAndAddModule,
    HealthModule,
    AuthModule,
    AdminModule,
    MarketModule,
    InsightsModule,
    ReportsModule,
  ],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
