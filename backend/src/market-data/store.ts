import type { AgingMention } from './aging-mention';
import type { ObservationKind, PipelineStepSummary, PriceTaxBasis, SyncStatus, ValuationBasis, WineTypeCode } from './contract';
import type { DatasetSnapshot, DatasetWithdrawalReport } from './dataset-withdrawal';
import type { FxRateRecord, ProducerKind, TrackedWine, WineRegionCode } from './types';

/**
 * Accès base des données de marché. Deux implémentations :
 * `SupabaseMarketStore` (clé secrète côté serveur, persistant) et
 * `MemoryMarketStore` (Supabase non configuré : données perdues au
 * redémarrage ; aussi utilisé par les tests). Les services n'écrivent jamais
 * de SQL eux-mêmes.
 */

export interface SourceRow {
  id: string;
  name: string;
  kind: string;
  access: string;
  homepage: string | null;
  requiredEnv: string[];
  produces: ObservationKind[];
  licenseNote: string;
  enabled: boolean;
  syncIntervalMinutes: number;
  lastSyncAt: string | null;
  lastStatus: SyncStatus | null;
  lastError: string | null;
  observationsCount: number;
}

export interface ProducerRow {
  id: string;
  name: string;
  slug: string;
  wikidataId: string | null;
}

export interface NewProducer {
  name: string;
  slug: string;
  kind: ProducerKind;
  region: WineRegionCode;
  country: string;
  wikidataId?: string | null;
  website?: string | null;
}

export interface AppellationRow {
  id: string;
  name: string;
  /** Région de l'appellation (déduction de la région d'un produit à code-barres). */
  region?: WineRegionCode;
}

export interface NewAppellation {
  name: string;
  slug: string;
  region: WineRegionCode;
  country: string;
  designation: string | null;
}

export interface WineIndexEntry {
  wineId: string;
  name: string;
  slug: string;
  producerId: string;
  producerName: string;
  lwin7: string | null;
  classification: string | null;
  /** Autres libellés usuels (`wines.metadata.aliases`). */
  aliases: string[];
  /** Codes-barres EAN / GTIN connus (`wines.metadata.barcodes`). */
  barcodes?: string[];
  /** Mention de vieillissement espagnole (`wines.metadata.agingMention`), à défaut lue dans le nom. */
  agingMention?: AgingMention | null;
  vintages: { id: string; vintage: string; lwin11: string | null }[];
}

export interface NewWine {
  producerId: string;
  appellationId: string | null;
  name: string;
  slug: string;
  lwin7: string | null;
  wineType: WineTypeCode;
  region: WineRegionCode;
  country: string;
  classification: string | null;
  metadata: Record<string, unknown>;
}

/** Millésime demandé pour un vin du référentiel. */
export interface VintagePair {
  wineId: string;
  vintage: string;
}

/** Clé d'un couple vin × millésime (`ensureVintages`). */
export function vintageKey(wineId: string, vintage: string): string {
  return `${wineId}|${vintage}`;
}

export interface WineSearchHit {
  wineId: string;
  wineName: string;
  producerName: string;
  similarity: number;
}

/** Ligne prête pour `market_observations` (noms de colonnes SQL). */
export interface ObservationInsert {
  source_id: string;
  sync_run_id: string | null;
  wine_vintage_id: string;
  kind: ObservationKind;
  raw_name: string;
  match_confidence: number;
  price: number;
  currency: string;
  fx_rate_per_eur: number;
  price_eur: number;
  price_eur_75cl: number;
  includes_buyer_premium: boolean | null;
  buyer_premium_pct: number | null;
  includes_vat: boolean | null;
  /** Base fiscale (#199) ; absente = valeur par défaut de la colonne (`inconnu`). */
  tax_country?: string | null;
  price_tax_basis?: PriceTaxBasis;
  includes_excise?: boolean | null;
  format: string;
  volume_ml: number;
  lot_quantity: number;
  observed_at: string;
  country: string | null;
  venue: string | null;
  sale_name: string | null;
  lot_number: string | null;
  external_ref: string | null;
  url: string | null;
  provenance: string | null;
  license: string;
  raw: Record<string, unknown>;
  dedup_key: string;
}

/** Observation relue pour la synthèse par millésime. */
export interface SummaryObservation {
  id: string;
  wineVintageId: string;
  sourceId: string;
  kind: ObservationKind;
  priceEur: number;
  priceEur75cl: number;
  format: string;
  observedAt: string;
  venue: string | null;
  provenance: string | null;
  externalRef: string | null;
  includesBuyerPremium: boolean | null;
  buyerPremiumPct: number | null;
  /** Statistique publiée par un agrégateur (`avg`, `min`, `max`), sinon null. */
  stat: string | null;
  // ── Vente distincte (#194) : nom de la vacation, pays et devise publiés ──
  saleName?: string | null;
  country?: string | null;
  currency?: string | null;
  // ── Base fiscale et fiche (#199) ──
  url?: string | null;
  includesVat?: boolean | null;
  taxCountry?: string | null;
  priceTaxBasis?: PriceTaxBasis | null;
  includesExcise?: boolean | null;
}

/** Ligne de `wine_market_summary` (hors colonne générée `is_eligible`). */
export interface SummaryRow {
  wine_vintage_id: string;
  basis: ValuationBasis;
  estimate_low: number | null;
  estimate_mid: number | null;
  estimate_high: number | null;
  comparables_count: number;
  sources_count: number;
  dispersion_ratio: number | null;
  median_age_days: number | null;
  insufficient_reason: string | null;
  last_sale_eur: number | null;
  last_sale_at: string | null;
  last_sale_venue: string | null;
  auction_results_12m: number;
  retail_min_eur: number | null;
  retail_avg_eur: number | null;
  retail_max_eur: number | null;
  retail_offers_count: number;
  listings_count: number;
  listings_min_eur: number | null;
  exchange_bid_eur: number | null;
  exchange_offer_eur: number | null;
  trend_12m_pct: number | null;
  liquidity_score: number | null;
  method_version: string;
  computed_at: string;
}

/** Ligne de `wine_valuations` (historique, unique par empreinte des preuves). */
export interface ValuationRow {
  wine_vintage_id: string;
  as_of: string;
  basis: ValuationBasis;
  estimate_low: number | null;
  estimate_mid: number | null;
  estimate_high: number | null;
  comparables_count: number;
  sources: string[];
  comparables: Record<string, unknown>[];
  evidence_hash: string;
  method_version: string;
}

export interface RunFinish {
  status: SyncStatus;
  itemsFetched: number;
  itemsInserted: number;
  itemsUpdated: number;
  itemsRejected: number;
  rejectionReasons: Record<string, number>;
  error: string | null;
  /** Journal par étape (`sync_runs.steps`). */
  steps?: PipelineStepSummary[];
}

export abstract class MarketStore {
  // ── Sources & journal ─────────────────────────────────────────────────────
  abstract listSources(): Promise<SourceRow[]>;
  /** Marque `echec` les synchronisations restées `en_cours` (fonction interrompue). */
  abstract failStaleRuns(startedBeforeIso: string): Promise<number>;
  abstract hasRunningRun(sourceId: string, startedAfterIso: string): Promise<boolean>;
  abstract startRun(sourceId: string, triggeredBy: 'cron' | 'admin' | 'import' | 'webhook'): Promise<{ id: string; startedAt: string }>;
  abstract finishRun(runId: string, finish: RunFinish): Promise<{ finishedAt: string }>;
  abstract updateSource(
    sourceId: string,
    patch: { lastSyncAt?: string; lastStatus: SyncStatus; lastError: string | null },
  ): Promise<void>;
  abstract refreshObservationCount(sourceId: string): Promise<void>;

  // ── Change ───────────────────────────────────────────────────────────────
  /** Dernier taux connu à la date (au plus `maxAgeDays` jours avant). */
  abstract findFxRate(currency: string, day: string, maxAgeDays: number): Promise<{ date: string; rate: number } | null>;
  /**
   * Tous les taux stockés d'une devise entre deux jours inclus (lecture par
   * pages) : une requête pour des centaines de dates au lieu d'une par date.
   */
  abstract loadFxRates(currency: string, fromDay: string, toDay: string): Promise<FxRateRecord[]>;
  abstract upsertFxRates(rates: FxRateRecord[]): Promise<number>;
  abstract latestFxRates(): Promise<Record<string, number>>;

  // ── Référentiel ──────────────────────────────────────────────────────────
  abstract loadProducers(): Promise<ProducerRow[]>;
  abstract insertProducers(rows: NewProducer[]): Promise<ProducerRow[]>;
  abstract updateProducer(id: string, patch: { wikidataId?: string; website?: string }): Promise<void>;
  abstract loadAppellations(): Promise<AppellationRow[]>;
  abstract insertAppellations(rows: NewAppellation[]): Promise<AppellationRow[]>;
  abstract loadWineIndex(): Promise<WineIndexEntry[]>;
  abstract insertWines(rows: NewWine[]): Promise<{ id: string; slug: string }[]>;
  abstract updateWine(
    id: string,
    patch: { lwin7?: string; classification?: string; appellationId?: string; barcodes?: string[] },
  ): Promise<void>;
  /** Millésime d'un vin connu (créé s'il est nouveau). */
  abstract ensureVintage(wineId: string, vintage: string, lwin11?: string | null): Promise<string>;
  /**
   * Millésimes de vins connus, créés par lots s'ils sont nouveaux (sans
   * LWIN-11) : identifiants par `vintageKey(wineId, vintage)`. Même résultat
   * que `ensureVintage` appelé pour chaque couple, en quelques requêtes.
   */
  abstract ensureVintages(pairs: readonly VintagePair[]): Promise<Map<string, string>>;
  abstract searchWines(query: string, limit: number): Promise<WineSearchHit[]>;
  abstract updateCriticScores(updates: { wineVintageId: string; score: number; source: string }[]): Promise<number>;
  abstract listTrackedWines(limit: number): Promise<TrackedWine[]>;

  // ── Observations & synthèses ─────────────────────────────────────────────
  /**
   * Observations déjà écrites, par clé de dédoublonnage → empreinte de leur
   * contenu (`raw.empreinte`, null si écrite avant les empreintes). `keys`
   * absent : toutes celles de la source (source à jeu complet, quelques pages) ;
   * sinon les clés données seulement.
   */
  abstract observationFingerprints(sourceId: string, keys?: readonly string[]): Promise<Map<string, string | null>>;
  abstract upsertObservations(rows: ObservationInsert[]): Promise<void>;
  /**
   * Aligne les observations de `sourceId` sur son jeu complet (#69) : exclut
   * (`excluded`, motif « retirée du jeu de données… ») celles dont la référence
   * n'y figure plus, réintègre celles que ce même motif excluait et qui y sont
   * revenues, et supprime de l'historique des cotes (`wine_valuations`) les
   * lignes qui citent une observation hors du jeu. Idempotent ; ne lit ni
   * n'écrit aucune autre source (`dataset-withdrawal.ts`).
   */
  abstract reconcileDataset(sourceId: string, snapshot: DatasetSnapshot): Promise<DatasetWithdrawalReport>;
  abstract loadObservations(vintageIds: string[]): Promise<SummaryObservation[]>;
  abstract vintagesWithObservationsSince(sourceId: string, sinceIso: string | null): Promise<string[]>;
  abstract staleSummaryVintages(computedBeforeIso: string, limit: number): Promise<string[]>;
  /** Parmi ces millésimes, ceux sans synthèse ou dont la synthèse date d'avant `computedBeforeIso`. */
  abstract vintagesNeedingSummary(vintageIds: readonly string[], computedBeforeIso: string): Promise<string[]>;
  abstract upsertSummaries(rows: SummaryRow[]): Promise<void>;
  abstract insertValuations(rows: ValuationRow[]): Promise<void>;
  abstract refreshIndices(): Promise<number>;
}
