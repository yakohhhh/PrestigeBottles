import { Module } from '@nestjs/common';
import { MARKET_SOURCES } from './market-source.interface';
import { MarketValuationService } from './market-valuation.service';
import { ValuationHistoryService } from './valuation-history.service';
import { createMarketSources } from './sources';
import { LocalSnapshotSource } from './sources/local-snapshot.source';

/**
 * Module marché (#69). Les ventes conclues ingérées par les connecteurs
 * (`market-data/`) arrivent dans le moteur via `SupabaseObservationsSource`
 * dès que la base est configurée ; sans base, seul le jeu local (tests) reste.
 */
@Module({
  providers: [
    LocalSnapshotSource,
    {
      provide: MARKET_SOURCES,
      useFactory: (local: LocalSnapshotSource) => createMarketSources(local),
      inject: [LocalSnapshotSource],
    },
    MarketValuationService,
    ValuationHistoryService,
  ],
  exports: [MarketValuationService, ValuationHistoryService],
})
export class MarketModule {}
