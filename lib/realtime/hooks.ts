'use client';

import {
  fetchAlerts,
  fetchAuctions,
  fetchBottleById,
  fetchBottleInsight,
  fetchBottles,
  fetchCellarInsights,
  fetchListings,
  fetchMarketOverview,
  fetchMarketSourceDetails,
  fetchMarketSources,
  fetchMarketWine,
  fetchMarketWines,
  fetchMyListings,
  fetchPortfolioAnalytics,
  fetchProducts,
  fetchRecommendations,
  fetchReports,
  fetchSyncRuns,
  fetchValuationHistory,
  type BottleInsight,
  type ListAuctionsParams,
  type ListListingsParams,
  type ListMarketWinesParams,
  type ListProductsParams,
} from '@/lib/api';
import { useState } from 'react';
import { useLiveQuery } from './use-live-query';
import type { TableSubscription } from './types';

/**
 * Hooks de données de l'application. Chacun : chargement initial via
 * `lib/api.ts`, mises à jour par Supabase Realtime pour les tables publiques,
 * actualisation périodique en repli, statut exposé pour l'indicateur
 * « Temps réel ».
 *
 * Données privées (cave, analyses, alertes, rapports) : pas de Realtime côté
 * navigateur (#142) ; « quasi temps réel » par rechargement au focus, après
 * chaque mutation (dans cet onglet ou un autre, via BroadcastChannel) et
 * toutes les 30 s tant que l'onglet est visible. Les vues dérivées du marché
 * (analyses, alertes, valorisation d'une bouteille) se rechargent aussi quand
 * la synthèse de marché publique change.
 */

const CELLAR_POLL_MS = 30_000;
const MARKET_POLL_MS = 60_000;

const MARKET_SUMMARY: TableSubscription[] = [{ table: 'wine_market_summary' }];

/** Signaux publics (`realtime_signals`) : aucune ligne métier n'est diffusée. */
export const LISTINGS_SIGNAL = { table: 'realtime_signals', filter: 'topic=eq.annonces' } as const satisfies TableSubscription;
export const CATALOGUE_SIGNAL = { table: 'realtime_signals', filter: 'topic=eq.catalogue' } as const satisfies TableSubscription;

// ─── Cave (privée) ───────────────────────────────────────────────────────────

export function useCellar() {
  return useLiveQuery({
    privateData: true,
    key: 'cellar',
    fetcher: fetchBottles,
    topics: ['cellar'],
    pollMs: CELLAR_POLL_MS,
    debounceMs: 300,
  });
}

export function useBottle(id: string | undefined) {
  return useLiveQuery({
    privateData: true,
    key: `bottle:${id}`,
    fetcher: () => fetchBottleById(id!),
    topics: ['cellar'],
    pollMs: CELLAR_POLL_MS,
    debounceMs: 300,
    enabled: Boolean(id),
  });
}

export function useBottleInsight(id: string | undefined, wineVintageId?: string | null) {
  return useLiveQuery({
    privateData: true,
    key: `insight:${id}`,
    fetcher: () => fetchBottleInsight(id!),
    topics: ['cellar'],
    tables: wineVintageId
      ? [{ table: 'wine_market_summary', filter: `wine_vintage_id=eq.${wineVintageId}` }]
      : MARKET_SUMMARY,
    pollMs: CELLAR_POLL_MS,
    debounceMs: 2_000,
    enabled: Boolean(id),
  });
}

export function useValuationHistory(id: string | undefined) {
  return useLiveQuery({
    privateData: true,
    key: `valuations:${id}`,
    fetcher: () => fetchValuationHistory(id!),
    topics: ['cellar'],
    pollMs: CELLAR_POLL_MS,
    debounceMs: 2_000,
    enabled: Boolean(id),
  });
}

/** Valorisations de la cave chargées page par page (#257). */
export interface CellarInsightsProgress {
  items: BottleInsight[];
  /** Références de la cave (toutes pages). */
  total: number;
  /**
   * Faux tant que des pages restent à charger. Vrai aussi quand le plafond
   * de `MAX_INSIGHT_PAGES` a tronqué la cave : `items.length < total`.
   */
  complete: boolean;
}

/**
 * Garde-fou : au-delà, la cave est tronquée (20 pages de
 * `CELLAR_INSIGHTS_PAGE_SIZE`, 50 références → 1 000 références).
 */
const MAX_INSIGHT_PAGES = 20;

/**
 * Valorisations de toute la cave, calculées côté serveur et lues page par
 * page (`GET /insights/bottles`, #257) : une requête par page au lieu d'une
 * par référence (limite publique de 100 requêtes / minute). Les pages déjà
 * reçues s'affichent pendant le chargement des suivantes.
 */
export function useCellarInsights(cellarKey: string, enabled: boolean) {
  const [partial, setPartial] = useState<{ key: string; progress: CellarInsightsProgress } | null>(null);
  const key = `cellar-insights:${cellarKey}`;
  const query = useLiveQuery<CellarInsightsProgress>({
    privateData: true,
    key,
    fetcher: async () => {
      const items: BottleInsight[] = [];
      let page = 1;
      let totalPages = 1;
      let total = 0;
      do {
        const next = await fetchCellarInsights(page);
        items.push(...next.items);
        total = next.total;
        totalPages = Math.min(next.totalPages, MAX_INSIGHT_PAGES);
        if (page < totalPages) setPartial({ key, progress: { items: [...items], total, complete: false } });
        page += 1;
      } while (page <= totalPages);
      return { items, total, complete: true };
    },
    topics: ['cellar'],
    tables: MARKET_SUMMARY,
    // Une requête par page et par minute : bien sous la limite de 100 / minute.
    pollMs: MARKET_POLL_MS,
    debounceMs: 3_000,
    enabled,
  });
  // Dernier résultat complet d'abord ; à défaut, les pages déjà reçues.
  const progress = query.data ?? (partial?.key === key ? partial.progress : null);
  return { ...query, data: progress };
}

export function usePortfolioAnalytics() {
  return useLiveQuery({
    privateData: true,
    key: 'portfolio',
    fetcher: fetchPortfolioAnalytics,
    topics: ['cellar'],
    tables: MARKET_SUMMARY,
    pollMs: CELLAR_POLL_MS,
    debounceMs: 3_000,
  });
}

export function useAlerts() {
  return useLiveQuery({
    privateData: true,
    key: 'alerts',
    fetcher: fetchAlerts,
    topics: ['cellar'],
    tables: MARKET_SUMMARY,
    pollMs: CELLAR_POLL_MS,
    debounceMs: 3_000,
  });
}

export function useRecommendations() {
  return useLiveQuery({
    privateData: true,
    key: 'recommendations',
    fetcher: fetchRecommendations,
    topics: ['cellar'],
    tables: MARKET_SUMMARY,
    pollMs: CELLAR_POLL_MS,
    debounceMs: 3_000,
  });
}

export function useReports() {
  return useLiveQuery({
    privateData: true,
    key: 'reports',
    fetcher: fetchReports,
    topics: ['reports'],
    pollMs: CELLAR_POLL_MS,
    debounceMs: 300,
  });
}

// ─── Marché (public) ─────────────────────────────────────────────────────────

export function useMarketOverview() {
  return useLiveQuery({
    key: 'market-overview',
    fetcher: fetchMarketOverview,
    tables: [
      { table: 'market_index_points' },
      { table: 'wine_market_summary' },
      { table: 'market_sources' },
      { table: 'market_observations', event: 'INSERT' },
    ],
    topics: ['market-sync'],
    pollMs: MARKET_POLL_MS,
    // Une synchronisation insère des centaines de lignes : un seul rechargement.
    debounceMs: 2_000,
  });
}

export function useMarketWines(params: ListMarketWinesParams = {}, { enabled = true }: { enabled?: boolean } = {}) {
  return useLiveQuery({
    key: `market-wines:${JSON.stringify(params)}`,
    fetcher: () => fetchMarketWines(params),
    tables: MARKET_SUMMARY,
    topics: ['market-sync'],
    pollMs: MARKET_POLL_MS,
    debounceMs: 2_000,
    enabled,
  });
}

export function useMarketWine(wineVintageId: string | null | undefined) {
  const filter = `wine_vintage_id=eq.${wineVintageId}`;
  return useLiveQuery({
    key: `market-wine:${wineVintageId}`,
    fetcher: () => fetchMarketWine(wineVintageId!),
    tables: [
      { table: 'wine_market_summary', filter },
      { table: 'market_observations', filter },
      LISTINGS_SIGNAL,
    ],
    topics: ['market-sync'],
    pollMs: MARKET_POLL_MS,
    debounceMs: 1_000,
    enabled: Boolean(wineVintageId),
  });
}

export function useAuctions(params: ListAuctionsParams = {}) {
  return useLiveQuery({
    key: `auctions:${JSON.stringify(params)}`,
    fetcher: () => fetchAuctions(params),
    tables: [{ table: 'market_observations' }],
    topics: ['market-sync'],
    pollMs: MARKET_POLL_MS,
    debounceMs: 2_000,
  });
}

export function useMarketSources() {
  return useLiveQuery({
    key: 'market-sources',
    fetcher: fetchMarketSources,
    tables: [{ table: 'market_sources' }],
    topics: ['market-sync'],
    pollMs: MARKET_POLL_MS,
  });
}

/** Administration : sources avec l'erreur complète, réservée à l'admin (#253). */
export function useMarketSourceDetails() {
  return useLiveQuery({
    privateData: true,
    key: 'market-source-details',
    fetcher: fetchMarketSourceDetails,
    tables: [{ table: 'market_sources' }],
    topics: ['market-sync'],
    pollMs: 15_000,
    debounceMs: 500,
  });
}

/** Administration : `sync_runs` n'est lisible que par un admin, donc pas diffusé au navigateur. */
export function useSyncRuns() {
  return useLiveQuery({
    privateData: true,
    key: 'sync-runs',
    fetcher: fetchSyncRuns,
    tables: [{ table: 'market_sources' }],
    topics: ['market-sync'],
    pollMs: 15_000,
    debounceMs: 500,
  });
}

// ─── Annonces et catalogue (publics) ─────────────────────────────────────────

export function useListings(params: ListListingsParams = {}) {
  return useLiveQuery({
    key: `listings:${JSON.stringify(params)}`,
    fetcher: () => fetchListings(params),
    tables: [LISTINGS_SIGNAL],
    topics: ['listings'],
    pollMs: MARKET_POLL_MS,
  });
}

export function useMyListings() {
  return useLiveQuery({
    privateData: true,
    key: 'my-listings',
    fetcher: fetchMyListings,
    // Signal public sans donnée privée ; les brouillons suivent aussi
    // l'invalidation locale et l'actualisation périodique.
    tables: [LISTINGS_SIGNAL],
    topics: ['listings'],
    pollMs: CELLAR_POLL_MS,
    debounceMs: 300,
  });
}

export function useProducts(params: ListProductsParams = {}) {
  return useLiveQuery({
    key: `products:${JSON.stringify(params)}`,
    fetcher: () => fetchProducts(params),
    // Le signal couvre aussi les désactivations, invisibles pour la RLS anonyme.
    tables: [{ table: 'products' }, CATALOGUE_SIGNAL],
    pollMs: MARKET_POLL_MS,
  });
}
