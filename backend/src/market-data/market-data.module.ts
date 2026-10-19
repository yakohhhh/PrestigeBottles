import { Inject, Module, type OnApplicationBootstrap, type OnApplicationShutdown } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { startMarketAutoSync, stopMarketAutoSync } from './auto-sync';
import { createMarketDataServices, type MarketDataServices } from './create-services';
import { MARKET_DATA_SERVICES } from './market-data.tokens';
import { MarketController } from './market.controller';

/**
 * Données de marché : connecteurs, ingestion, synchronisation et lecture
 * (`/api/market/*`). Le cron serverless passe par `app/api/cron/market-sync` ;
 * en mode mémoire (Supabase non configuré) et en développement, ce processus
 * synchronise lui-même les sources publiques (`auto-sync.ts`).
 */
@Module({
  imports: [AuthModule],
  controllers: [MarketController],
  providers: [{ provide: MARKET_DATA_SERVICES, useFactory: () => createMarketDataServices() }],
  exports: [MARKET_DATA_SERVICES],
})
export class MarketDataModule implements OnApplicationBootstrap, OnApplicationShutdown {
  constructor(@Inject(MARKET_DATA_SERVICES) private readonly services: MarketDataServices) {}

  onApplicationBootstrap(): void {
    startMarketAutoSync(this.services, { origin: 'nest' });
  }

  onApplicationShutdown(): void {
    stopMarketAutoSync();
  }
}
