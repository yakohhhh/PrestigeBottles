import type { BottleFormatName } from '../shared/eligibility';
import type { ObservationKind, WineTypeCode } from './contract';
import type { DatasetSnapshot } from './dataset-withdrawal';
import { REGIONS, type Region } from '../shared/regions';

/** Alias historique du module marché ; définition unique : `shared/regions.ts`. */
export type WineRegionCode = Region;
export const WINE_REGIONS: readonly WineRegionCode[] = REGIONS;

export type ProducerKind = 'chateau' | 'domaine' | 'maison_champagne' | 'negociant' | 'cooperative' | 'autre';

/**
 * Observation brute telle que publiée par une source, avant appariement,
 * conversion de devise et contrôle d'éligibilité.
 */
export interface RawObservation {
  /** Libellé publié (conservé dans `raw_name` pour l'audit de l'appariement). */
  wineName: string;
  producer?: string | null;
  /** « 2015 » ou « NV » ; null si la source ne le précise pas (observation refusée). */
  vintage: string | null;
  region?: string | null;
  /** Appellation publiée par la source (« Saint-Joseph »), si elle la précise. */
  appellation?: string | null;
  wineType?: WineTypeCode | null;
  /** État publié (niveau, étiquette, capsule) ; absent = non renseigné, jamais « parfait ». */
  condition?: { ullage?: string | null; label?: string | null; capsule?: string | null } | null;
  kind: ObservationKind;
  /** Prix d'UNE bouteille du format indiqué, dans la devise de la source. */
  price: number;
  currency: string;
  format?: BottleFormatName | null;
  volumeMl?: number | null;
  lotQuantity?: number | null;
  includesBuyerPremium?: boolean | null;
  buyerPremiumPct?: number | null;
  includesVat?: boolean | null;
  /** Date de la vente / de l'observation (ISO 8601). */
  observedAt: string;
  country?: string | null;
  venue?: string | null;
  saleName?: string | null;
  lotNumber?: string | null;
  url?: string | null;
  provenance?: string | null;
  /** Référence stable chez la source : base de la clé de déduplication. */
  externalRef?: string | null;
  /** Droit d'usage (contrat, licence, CGU de l'API). */
  license: string;
  /** LWIN-7 ou LWIN-11 fourni par la source, prioritaire pour l'appariement. */
  lwin?: string | null;
  /** Code-barres EAN / GTIN du produit (Open Prices) : apparié via `wines.metadata.barcodes`. */
  barcode?: string | null;
  /** Millésime déjà résolu (requête par vin suivi). */
  wineVintageId?: string | null;
  matchConfidence?: number | null;
  /** Ligne du fichier importé (1 = première ligne de données). */
  line?: number;
  raw?: Record<string, unknown>;
}

export interface ProducerRecord {
  name: string;
  kind?: ProducerKind;
  region?: WineRegionCode;
  country?: string;
  wikidataId?: string | null;
  website?: string | null;
}

export interface AppellationRecord {
  name: string;
  region: WineRegionCode;
  country: string;
  designation?: string | null;
}

export interface WineRecord {
  name: string;
  producer: ProducerRecord;
  appellation?: AppellationRecord | null;
  lwin7?: string | null;
  wineType: WineTypeCode;
  region: WineRegionCode;
  country: string;
  classification?: string | null;
  metadata?: Record<string, unknown>;
}

/**
 * Produit identifié par code-barres dans une base de référence ouverte
 * (Open Food Facts / Open Prices, ODbL) : marque, nom commercial,
 * catégories. Sert à rattacher (ou créer) la cuvée correspondante.
 */
export interface BarcodeProductRecord {
  barcode: string;
  /** Nom commercial publié (« Champagne Rosé Impérial »). */
  productName: string;
  /** Première marque publiée : producteur ou maison (« Moët & Chandon »). */
  brand: string;
  /** Étiquettes de catégories Open Food Facts (`en:champagnes`, `fr:saint-joseph`…). */
  categories: string[];
  volumeMl?: number | null;
  /** Source du produit, conservée dans `wines.metadata.source`. */
  source: string;
}

export interface FxRateRecord {
  currency: string;
  /** YYYY-MM-DD (date effective publiée par la BCE). */
  date: string;
  /** 1 EUR = ratePerEur unités de la devise. */
  ratePerEur: number;
  source: string;
}

export interface CriticScoreRecord {
  wineName: string;
  producer?: string | null;
  vintage: string;
  lwin7?: string | null;
  lwin11?: string | null;
  score: number;
  source: string;
}

/** Résultat d'un connecteur : observations et/ou référentiel, taux, notes. */
export interface ConnectorOutput {
  itemsFetched: number;
  observations?: RawObservation[];
  producers?: ProducerRecord[];
  wines?: WineRecord[];
  /** Créer les producteurs inconnus (sinon seuls les vins de producteurs connus sont importés). */
  createProducers?: boolean;
  /** Produits à code-barres : rattachés au référentiel (créés si vin / champagne avéré). */
  barcodeProducts?: BarcodeProductRecord[];
  fxRates?: FxRateRecord[];
  criticScores?: CriticScoreRecord[];
  /** Lignes refusées par le connecteur lui-même (format, type exclu…). */
  rejected?: { reason: string; detail?: string; line?: number }[];
  /** Vrai si la collecte a été interrompue (budget, erreurs partielles). */
  partial?: boolean;
  warnings?: string[];
  /**
   * Jeu complet de la source (toutes ses références externes) : les
   * observations déjà écrites qui n'y figurent plus sont exclues des cotes et
   * leurs millésimes recalculés (`dataset-withdrawal.ts`). Ignoré quand la
   * collecte est partielle.
   */
  dataset?: DatasetSnapshot;
}

/** Bouteille suivie : base des requêtes par vin (Wine-Searcher, Liv-ex, eBay). */
export interface TrackedWine {
  wineVintageId: string;
  wineId: string;
  wineName: string;
  producerName: string;
  vintage: string;
  lwin7: string | null;
  lwin11: string | null;
}

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export interface SyncContext {
  /** Échéance absolue (epoch ms) : au-delà, le connecteur s'arrête et renvoie `partial`. */
  deadline: number;
  fetch: FetchLike;
  sleep: (ms: number) => Promise<void>;
  now: () => Date;
  /** Vins × millésimes suivis (paginés côté base). */
  trackedWines: () => Promise<TrackedWine[]>;
  /** Derniers taux connus (1 EUR = x devise), pour les filtres de prix côté API. */
  latestFxRates: () => Promise<Record<string, number>>;
  lastSyncAt: string | null;
}

export type ConnectorPhase = 'change' | 'referentiel' | 'notes' | 'prix' | 'interne';

export interface MarketConnector {
  readonly id: string;
  readonly phase: ConnectorPhase;
  isConfigured(): boolean;
  /** Variables manquantes (noms seulement) pour un message d'état explicite. */
  missingConfiguration(): string[];
  fetch(ctx: SyncContext): Promise<ConnectorOutput>;
}
