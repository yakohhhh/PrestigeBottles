import { databaseConfigured } from '../database/supabase-admin';
import { createConnectors } from './connectors';
import { FrankfurterClient } from './connectors/frankfurter.connector';
import { OpenFoodFactsClient } from './connectors/open-food-facts';
import { MarketIngestionService } from './ingestion.service';
import { MarketQueryService } from './market-query.service';
import { MarketSummaryService } from './market-summary.service';
import { MarketSyncService } from './market-sync.service';
import type { MarketStore } from './store';
import { SupabaseMarketStore } from './supabase-store';
import type { FetchLike, MarketConnector } from './types';

export interface MarketDataServices {
  store: MarketStore;
  connectors: MarketConnector[];
  query: MarketQueryService;
  ingestion: MarketIngestionService;
  summaries: MarketSummaryService;
  sync: MarketSyncService;
  /** Identification par code-barres (Open Food Facts), sans prix. */
  barcode: OpenFoodFactsClient;
}

export interface MarketDataServicesOptions {
  store?: MarketStore;
  connectors?: MarketConnector[];
  fetch?: FetchLike;
  sleep?: (ms: number) => Promise<void>;
  now?: () => Date;
  databaseConfigured?: () => boolean;
}

/**
 * Assemble les services de données de marché. Même câblage pour le module
 * NestJS (`MarketDataModule`) et le backend embarqué de Next
 * (`lib/server/market-routes.ts`, route cron). Sans Supabase configuré, la
 * lecture renvoie des réponses vides et la synchronisation des statuts `ignore`.
 */
export function createMarketDataServices(options: MarketDataServicesOptions = {}): MarketDataServices {
  const isConfigured = options.databaseConfigured ?? databaseConfigured;
  const store = options.store ?? new SupabaseMarketStore();
  const connectors = options.connectors ?? createConnectors();
  const frankfurter = new FrankfurterClient({ fetch: options.fetch, sleep: options.sleep });
  const ingestion = new MarketIngestionService(store, frankfurter);
  const summaries = new MarketSummaryService(store);
  const sync = new MarketSyncService(store, connectors, ingestion, summaries, {
    fetch: options.fetch,
    sleep: options.sleep,
    now: options.now,
    databaseConfigured: isConfigured,
  });
  return {
    store,
    connectors,
    query: new MarketQueryService(undefined, isConfigured),
    ingestion,
    summaries,
    sync,
    barcode: new OpenFoodFactsClient({ fetch: options.fetch, sleep: options.sleep }),
  };
}

/** Instance unique par processus / instance de fonction (survit au HMR). */
export function getMarketDataServices(): MarketDataServices {
  const holder = globalThis as typeof globalThis & { __pbMarketData?: MarketDataServices };
  holder.__pbMarketData ??= createMarketDataServices();
  return holder.__pbMarketData;
}
