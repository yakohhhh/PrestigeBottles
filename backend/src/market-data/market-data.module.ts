import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { createMarketDataServices } from './create-services';
import { MARKET_DATA_SERVICES } from './market-data.tokens';
import { MarketController } from './market.controller';

/**
 * Données de marché : connecteurs, ingestion, synchronisation et lecture
 * (`/api/market/*`). Le cron serverless passe par `app/api/cron/market-sync`.
 */
@Module({
  imports: [AuthModule],
  controllers: [MarketController],
  providers: [{ provide: MARKET_DATA_SERVICES, useFactory: () => createMarketDataServices() }],
  exports: [MARKET_DATA_SERVICES],
})
export class MarketDataModule {}
