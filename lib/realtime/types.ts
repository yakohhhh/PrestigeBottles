/**
 * État de fraîcheur d'une vue :
 * - `live` : abonnée aux changements Supabase Realtime (tables publiques) ;
 * - `polling` : actualisation périodique (Realtime indisponible, ou données
 *   privées que le navigateur ne peut pas recevoir en direct, cf. #142) ;
 * - `offline` : réseau coupé ou backend injoignable.
 */
export type RealtimeStatus = 'live' | 'polling' | 'offline';

/** Tables publiques diffusées par Supabase Realtime (RLS `anon`). */
export type PublicTable =
  | 'market_observations'
  | 'wine_market_summary'
  | 'market_index_points'
  | 'market_sources'
  | 'products'
  /**
   * Signal public (sujet + date) mis à jour par trigger : les annonces ne sont
   * pas diffusées telles quelles, leurs lignes contiennent le vendeur et la
   * bouteille de cave d'origine (revue PR #179).
   */
  | 'realtime_signals';

export type ChangeEvent = 'INSERT' | 'UPDATE' | 'DELETE' | '*';

export interface TableSubscription {
  table: PublicTable;
  /** Filtre PostgREST de Realtime, ex. `wine_vintage_id=eq.<uuid>`. */
  filter?: string;
  event?: ChangeEvent;
}

/** Changement reçu : lignes brutes (colonnes snake_case de la base). */
export interface TableChange {
  table: PublicTable;
  eventType: Exclude<ChangeEvent, '*'>;
  new: Record<string, unknown>;
  old: Record<string, unknown>;
}

/** Sujets d'invalidation locale (mutations dans cet onglet ou un autre). */
export type InvalidationTopic = 'cellar' | 'listings' | 'reports' | 'market-sync';
