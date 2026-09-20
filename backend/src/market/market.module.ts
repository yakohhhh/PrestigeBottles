import { Module } from '@nestjs/common';
import { MARKET_SOURCES } from './market-source.interface';
import { MarketValuationService } from './market-valuation.service';
import { ValuationHistoryService } from './valuation-history.service';
import { LocalSnapshotSource } from './sources/local-snapshot.source';

/**
 * Module marché (#69). Les connecteurs temps réel (Wine-Searcher, iDealwine,
 * Liv-ex, maisons d'enchères) s'ajoutent à la liste MARKET_SOURCES sans
 * toucher au moteur de valorisation.
 */
@Module({
  providers: [
    LocalSnapshotSource,
    {
      provide: MARKET_SOURCES,
      useFactory: (local: LocalSnapshotSource) => [local],
      inject: [LocalSnapshotSource],
    },
    MarketValuationService,
    ValuationHistoryService,
  ],
  exports: [MarketValuationService, ValuationHistoryService],
})
export class MarketModule {}
