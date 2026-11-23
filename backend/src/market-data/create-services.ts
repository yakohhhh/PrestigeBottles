import { databaseConfigured } from '../database/supabase-admin';
import { createConnectors } from './connectors';
import { FrankfurterClient } from './connectors/frankfurter.connector';
import { GrapemindsClient } from './connectors/grapeminds';
import { OpenFoodFactsClient } from './connectors/open-food-facts';
import type { MarketStorage } from './contract';
import { envValue } from './env';
import { BottleMarketLookupService } from './bottle-lookup.service';
import { MarketIngestionService } from './ingestion.service';
import { MemoryMarketQueries } from './memory-query.service';
import { MemoryMarketStore } from './memory-store';
import { MarketQueryService } from './market-query.service';
import { MarketSummaryService } from './market-summary.service';
import { MarketSyncService } from './market-sync.service';
import type { MarketStore } from './store';
import { SupabaseMarketStore } from './supabase-store';
import type { FetchLike, MarketConnector } from './types';
import { WineProfileService } from './wine-profile.service';

export interface MarketDataServices {
  /** `supabase` (persistant), `memoire` (Supabase non configuré, perdu au redémarrage) ou `aucun`. */
  mode: MarketStorage;
  store: MarketStore;
  connectors: MarketConnector[];
  query: MarketQueryService;
  ingestion: MarketIngestionService;
  summaries: MarketSummaryService;
  sync: MarketSyncService;
  /** Identification par code-barres (Open Food Facts), sans prix. */
  barcode: OpenFoodFactsClient;
  /** Ventes et prix connus pour une bouteille de cave. */
  lookup: BottleMarketLookupService;
  /**
   * Fiche du vin (grapeminds) consultée à la demande : jamais synchronisée ni
   * stockée en base, cache mémoire de courte durée (conditions grapeminds).
   */
  profile: WineProfileService;
}

export interface MarketDataServicesOptions {
  store?: MarketStore;
  connectors?: MarketConnector[];
  fetch?: FetchLike;
  sleep?: (ms: number) => Promise<void>;
  now?: () => Date;
  databaseConfigured?: () => boolean;
  /** Impose le mode de stockage (tests) ; sinon déduit de l'environnement. */
  mode?: MarketStorage;
}

/**
 * Mode de stockage au démarrage : Supabase s'il est configuré, sinon la
 * mémoire du processus (désactivable par `MARKET_MEMORY_STORE=0`).
 */
export function marketStorageMode(isConfigured: () => boolean = databaseConfigured): MarketStorage {
  if (isConfigured()) return 'supabase';
  return envValue('MARKET_MEMORY_STORE') === '0' ? 'aucun' : 'memoire';
}

/**
 * Assemble les services de données de marché. Même câblage pour le module
 * NestJS (`MarketDataModule`) et le backend embarqué de Next
 * (`lib/server/market-routes.ts`, route cron).
 *
 * - Supabase configuré : lecture / écriture en base.
 * - Sinon : stockage en mémoire pré-rempli du référentiel ; les sources
 *   publiques (BCE, Wikidata, Open Prices) s'y synchronisent et la lecture
 *   renvoie `databaseConfigured: false`, `storage: 'memoire'`.
 * - `MARKET_MEMORY_STORE=0` : réponses vides et synchronisations `ignore`.
 */
export function createMarketDataServices(options: MarketDataServicesOptions = {}): MarketDataServices {
  const isConfigured = options.databaseConfigured ?? databaseConfigured;
  const mode = options.mode ?? marketStorageMode(isConfigured);
  const store = options.store ?? (mode === 'supabase' ? new SupabaseMarketStore() : MemoryMarketStore.withReferentiel());
  const connectors = options.connectors ?? createConnectors();
  const frankfurter = new FrankfurterClient({ fetch: options.fetch, sleep: options.sleep });
  const ingestion = new MarketIngestionService(store, frankfurter);
  const summaries = new MarketSummaryService(store);
  const memory = mode === 'memoire' && store instanceof MemoryMarketStore ? store : null;
  const sync = new MarketSyncService(store, connectors, ingestion, summaries, {
    fetch: options.fetch,
    sleep: options.sleep,
    now: options.now,
    // Écritures possibles : base configurée, ou stockage en mémoire.
    databaseConfigured: memory ? () => true : mode === 'supabase' ? isConfigured : () => false,
  });
  // Même horloge que la synchronisation : l'estimation explicable de la fiche
  // marché (mode mémoire) est calculée à la date injectée, pas à l'horloge murale.
  const query = new MarketQueryService(undefined, mode === 'supabase' ? isConfigured : () => false, memory ? new MemoryMarketQueries(memory, options.now) : null);
  return {
    mode: memory ? 'memoire' : mode === 'supabase' ? 'supabase' : 'aucun',
    store,
    connectors,
    query,
    ingestion,
    summaries,
    sync,
    barcode: new OpenFoodFactsClient({ fetch: options.fetch, sleep: options.sleep }),
    lookup: new BottleMarketLookupService(query, { fetch: options.fetch }),
    profile: new WineProfileService(new GrapemindsClient({ fetch: options.fetch, sleep: options.sleep }), { now: options.now }),
  };
}

/** Instance unique par processus / instance de fonction (survit au HMR). */
export function getMarketDataServices(): MarketDataServices {
  const holder = globalThis as typeof globalThis & { __pbMarketData?: MarketDataServices };
  holder.__pbMarketData ??= createMarketDataServices();
  return holder.__pbMarketData;
}
