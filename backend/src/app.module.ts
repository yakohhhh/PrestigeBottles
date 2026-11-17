import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { ClientThrottlerGuard } from './common/client-throttler.guard';
import { OcrModule } from './ocr/ocr.module';
import { BottlesModule } from './bottles/bottles.module';
import { ScanAndAddModule } from './scan-and-add/scan-and-add.module';
import { HealthModule } from './health/health.module';
import { AuthModule } from './auth/auth.module';
import { AdminModule } from './admin/admin.module';
import { MarketModule } from './market/market.module';
import { MarketDataModule } from './market-data/market-data.module';
import { InsightsModule } from './insights/insights.module';
import { ReportsModule } from './reports/reports.module';
import { AnalyticsModule } from './analytics/analytics.module';
import { AlertsModule } from './alerts/alerts.module';
import { StorageModule } from './storage/storage.module';
import { AiModule } from './ai/ai.module';
import { MetricsModule } from './metrics/metrics.module';
import { ProductsModule } from './products/products.module';
import { CartModule } from './cart/cart.module';
import { ListingsModule } from './listings/listings.module';
import { isFeatureEnabled } from './common/features';

@Module({
  imports: [
    // Rate limiting global : 100 requêtes / minute / IP (les routes auth ont
    // des limites renforcées via @Throttle). Renvoie 429 + Retry-After.
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 100 }]),
    OcrModule,
    BottlesModule,
    ProductsModule,
    ScanAndAddModule,
    HealthModule,
    AuthModule,
    AdminModule,
    MarketModule,
    MarketDataModule,
    InsightsModule,
    ReportsModule,
    AnalyticsModule,
    AlertsModule,
    AiModule,
    MetricsModule,
    // Modules gelés (#210) : non montés en production, leurs routes répondent 404.
    ...(isFeatureEnabled('storage') ? [StorageModule] : []),
    ...(isFeatureEnabled('cart') ? [CartModule] : []),
    ...(isFeatureEnabled('marketplace') ? [ListingsModule] : []),
  ],
  providers: [{ provide: APP_GUARD, useClass: ClientThrottlerGuard }],
})
export class AppModule {}
