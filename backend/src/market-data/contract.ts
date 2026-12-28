/**
 * Contrat de l'API « données de marché » partagé par le backend (NestJS et
 * embarqué) et le frontend (`lib/api.ts`). Types purs, sans dépendance :
 * importable des deux côtés.
 *
 * Routes (préfixe `/api`, côté navigateur `/backend-api`) :
 *
 * | Méthode | Route                              | Accès  | Réponse                     |
 * | ------- | ---------------------------------- | ------ | --------------------------- |
 * | GET     | /market/overview                   | public | MarketOverview              |
 * | GET     | /market/wines                      | public | Paginated<MarketWine>       |
 * | GET     | /market/wines/:wineVintageId       | public | MarketWineDetail            |
 * | GET     | /market/auctions                   | public | AuctionsPage                |
 * | GET     | /market/sources                    | public | MarketSourceStatus[]        |
 * | GET     | /market/barcode/:code              | public | BarcodeLookupResult         |
 * | GET     | /market/sync-runs                  | admin  | SyncRunSummary[]            |
 * | POST    | /market/sync                       | admin  | SyncRunSummary[]            |
 * | POST    | /market/import                     | admin  | ImportResult                |
 * | GET     | /api/cron/market-sync (Next only)  | cron   | SyncRunSummary[]            |
 */

import type { CodedReason } from '../market/reason-codes';

export type WineTypeCode =
  | 'vin_rouge'
  | 'vin_blanc'
  | 'vin_rose'
  | 'vin_liquoreux'
  | 'vin_effervescent'
  | 'champagne'
  | 'vin_mute';

export type ObservationKind =
  | 'enchere_marteau'
  | 'enchere_frais_inclus'
  | 'transaction_bourse'
  | 'offre_bourse'
  | 'demande_bourse'
  | 'prix_marchand'
  | 'annonce_marketplace'
  | 'vente_marketplace'
  | 'vente_plateforme';

/** Natures qui correspondent à un prix réellement payé (base de la cote). */
export const REALIZED_KINDS: readonly ObservationKind[] = [
  'enchere_marteau',
  'enchere_frais_inclus',
  'transaction_bourse',
  'vente_marketplace',
  'vente_plateforme',
];

export type SyncStatus = 'en_cours' | 'succes' | 'partiel' | 'echec' | 'ignore';

/**
 * Base fiscale d'un prix (#199) : `ttc` (taxes comprises), `ht` (hors TVA),
 * `in_bond` (en entrepôt sous douane, hors droits et TVA), `inconnu`.
 * Les prix `ht` et `in_bond` n'entrent dans aucune cote.
 */
export type PriceTaxBasis = 'ttc' | 'ht' | 'in_bond' | 'inconnu';
export type ValuationBasis = 'ventes-comparables' | 'donnees-insuffisantes';

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

/** Une bouteille (vin × millésime) du référentiel, avec sa synthèse de marché. */
export interface MarketWine {
  wineVintageId: string;
  wineId: string;
  wineSlug: string;
  wineName: string;
  vintage: string;
  wineType: WineTypeCode;
  region: string;
  country: string;
  classification: string | null;
  producerName: string;
  appellationName: string | null;
  lwin7: string | null;
  lwin11: string | null;
  drinkFrom: number | null;
  drinkTo: number | null;
  criticScore: number | null;
  basis: ValuationBasis;
  /** Fourchette issue des ventes conclues (€ pour 75 cl), null si données insuffisantes. */
  estimateLow: number | null;
  estimateMid: number | null;
  estimateHigh: number | null;
  comparablesCount: number;
  sourcesCount: number;
  lastSaleEur: number | null;
  lastSaleAt: string | null;
  lastSaleVenue: string | null;
  auctionResults12m: number;
  retailMinEur: number | null;
  retailAvgEur: number | null;
  retailMaxEur: number | null;
  listingsCount: number;
  listingsMinEur: number | null;
  trend12mPct: number | null;
  liquidityScore: number | null;
  /** Valeur de référence ≥ 50 € : visible sur le site. */
  isEligible: boolean;
  computedAt: string | null;
}

export interface MarketObservation {
  id: string;
  sourceId: string;
  sourceName: string;
  kind: ObservationKind;
  rawName: string;
  price: number;
  currency: string;
  priceEur: number;
  priceEur75cl: number;
  includesBuyerPremium: boolean | null;
  buyerPremiumPct: number | null;
  format: string;
  lotQuantity: number;
  observedAt: string;
  country: string | null;
  venue: string | null;
  saleName: string | null;
  lotNumber: string | null;
  url: string | null;
  provenance: string | null;
  /** Pays dont la fiscalité s'applique au prix (ISO alpha-2) ; null in bond ou inconnu (#199). */
  taxCountry: string | null;
  priceTaxBasis: PriceTaxBasis;
  /** Accises comprises : vrai, faux (in bond) ou null si inconnu. */
  includesExcise: boolean | null;
}

export interface ValuationPoint {
  asOf: string;
  basis: ValuationBasis;
  low: number | null;
  mid: number | null;
  high: number | null;
  comparablesCount: number;
}

/**
 * Base d'une estimation explicable : `ventes-conclues` (≥ 3 ventes),
 * `prix-de-detail` (≥ 2 prix en magasin : jamais une valeur de revente) ou
 * `donnees-insuffisantes` (aucun chiffre).
 */
export type ExplainableEstimateBasis = 'ventes-conclues' | 'prix-de-detail' | 'donnees-insuffisantes';
export type EstimateConfidenceLevel = 'faible' | 'moyen' | 'eleve';
/**
 * Décision codée sur la cote (#70, `coteDecision` de backend/src/market/cote.ts) :
 * `abstention` (aucune cote), `indicatif` (confiance < 70) ou `confirmee` (≥ 70).
 */
export type EstimateDecision = 'abstention' | 'indicatif' | 'confirmee';

/** Estimation simple et explicable d'un vin × millésime (backend/src/market/explainable-estimate.ts). */
export interface ExplainableEstimate {
  basis: ExplainableEstimateBasis;
  /** P25 / médiane / P75 pondérés des prix nets comparables (€ TTC / 75 cl) ; null si données insuffisantes. */
  low: number | null;
  mid: number | null;
  high: number | null;
  /** Observations retenues pour la fourchette (de la base choisie) : lots vendus pour une cote. */
  observationsCount: number;
  /**
   * Ventes distinctes (maison + date + vacation) parmi les lots vendus retenus (#194) :
   * une cote en exige au moins 3, plusieurs lots d'une même vente comptent pour une.
   */
  salesCount?: number;
  sourcesCount: number;
  /** Lieux distincts : maisons de ventes pour une cote, lieux de relevé pour un prix de détail. */
  venuesCount: number;
  /** Première et dernière date d'observation retenue (AAAA-MM-JJ). */
  dateRange: { from: string; to: string } | null;
  /** Date de la dernière observation retenue (AAAA-MM-JJ). */
  updatedAt: string | null;
  computedAt: string;
  confidence: { score: number; level: EstimateConfidenceLevel; reasons: string[]; reasonCodes: CodedReason[] };
  /** Décision sur la cote (#70) ; `abstention` pour un repère de détail ou sans données. */
  decision?: EstimateDecision;
  /**
   * Repères « prix de détail » retenus (#199), un par fiche : lieu, pays et
   * régime fiscal ; `foreign` vrai hors de France (fiscalité et marges d'un
   * autre pays : jamais un prix français). Vide pour une cote.
   */
  benchmarks?: RetailBenchmark[];
  /** Étapes du calcul, en clair, avec les chiffres (langue de la requête). */
  explanation: string[];
  /** Code et paramètres de chaque étape, même ordre que `explanation` (#204). */
  explanationCodes: CodedReason[];
  methodVersion: string;
}

/** Un repère « prix de détail » de l'estimation explicable (#199). */
export interface RetailBenchmark {
  sourceId: string;
  venue: string | null;
  /** Pays dont la fiscalité s'applique (ISO alpha-2), null si inconnu. */
  taxCountry: string | null;
  priceTaxBasis: PriceTaxBasis;
  includesExcise: boolean | null;
  /** Hors de France : fiscalité, accises et marges d'un autre pays. */
  foreign: boolean;
  /** « SE, TTC, accises incluses ». */
  regimeLabel: string;
  priceEur75cl: number;
  /** Jour du relevé (AAAA-MM-JJ). */
  observedAt: string;
  url: string | null;
}

export interface MarketWineDetail {
  wine: MarketWine;
  valuationHistory: ValuationPoint[];
  /** Ventes conclues (enchères, bourses, plateformes), plus récentes d'abord. */
  sales: MarketObservation[];
  /** Prix marchands et offres de bourse : contexte, pas des ventes. */
  offers: MarketObservation[];
  /** Annonces actives sur d'autres plateformes. */
  listings: MarketObservation[];
  /** Estimation explicable calculée à la lecture depuis ces observations. */
  explainableEstimate: ExplainableEstimate;
}

export interface AuctionResult {
  id: string;
  observedAt: string;
  sourceId: string;
  venue: string | null;
  saleName: string | null;
  lotNumber: string | null;
  kind: ObservationKind;
  price: number;
  currency: string;
  priceEur: number;
  priceEur75cl: number;
  includesBuyerPremium: boolean | null;
  format: string;
  lotQuantity: number;
  url: string | null;
  wineVintageId: string;
  wineName: string;
  vintage: string;
  region: string;
  wineType: WineTypeCode;
}

export interface MarketIndexSeries {
  code: string;
  label: string;
  points: { date: string; value: number; constituents: number }[];
  latest: number | null;
  change30dPct: number | null;
  change12mPct: number | null;
}

/**
 * Mention exigée par la licence d'une source, à afficher là où ses données
 * sont montrées (pas seulement dans la documentation).
 */
export interface SourceAttribution {
  /** Texte affiché tel quel. */
  text: string;
  /** Même mention en espagnol, pour le parcours pilote (#203). */
  textEs?: string;
  /** Page de la source. */
  url: string;
  /** Texte de la licence. */
  licenseUrl: string;
}

/**
 * Attribution de la base LWIN (licence CC BY 4.0, #274). Texte repris à
 * l'identique dans `docs/market-data.md` (section LWIN) : la synchro LWIN ne
 * s'active en production (`LWIN_CSV_URL`) qu'une fois cette mention en ligne.
 */
export const LWIN_ATTRIBUTION: SourceAttribution = {
  text: 'Identifiants LWIN et données descriptives : base LWIN de Liv-ex Ltd (liv-ex.com/lwin), licence CC BY 4.0 ; données adaptées par Prestige Bottles',
  textEs: 'Identificadores LWIN y datos descriptivos: base LWIN de Liv-ex Ltd (liv-ex.com/lwin), licencia CC BY 4.0; datos adaptados por Prestige Bottles',
  url: 'https://www.liv-ex.com/lwin/',
  licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
};

/**
 * Nombre minimal de vins cotés (synthèses éligibles fondées sur des ventes
 * conclues) pour publier un indice (#252) : une moyenne de une ou deux cotes
 * n'est pas un indice. Même seuil dans `refresh_market_indices()` et
 * `MemoryMarketStore.refreshIndices()`.
 */
export const MIN_INDEX_CONSTITUENTS = 3;

/** Indice non publié faute de vins cotés : « indice indisponible : X vins cotés, N requis » (#252). */
export interface MarketIndexUnavailable {
  code: string;
  label: string;
  /** Vins cotés aujourd'hui dans le périmètre de l'indice. */
  constituents: number;
  /** Seuil de publication (`MIN_INDEX_CONSTITUENTS`). */
  required: number;
}

export interface MarketSourceStatus {
  id: string;
  name: string;
  kind: string;
  access: string;
  homepage: string | null;
  licenseNote: string;
  /** Attribution exigée par la licence (registre des sources), null si aucune. */
  attribution: SourceAttribution | null;
  /** Noms des variables d'environnement attendues (jamais leurs valeurs). */
  requiredEnv: string[];
  /** Identifiants présents côté serveur. */
  configured: boolean;
  enabled: boolean;
  lastSyncAt: string | null;
  lastStatus: SyncStatus | null;
  lastError: string | null;
  /** Échecs d'affilée dans `sync_runs`, passages en cours et ignorés exclus (#161). Absent en stockage mémoire. */
  consecutiveFailures?: number;
  observationsCount: number;
}

/** Source par défaut de l'écran d'import : le fichier au format modèle. */
export const MANUAL_IMPORT_SOURCE_ID = 'import-manuel';

/**
 * Sources où un administrateur importe un fichier au format modèle (`POST /market/import`) :
 * l'import manuel et les sources sous licence. LWIN, référentiel synchronisé depuis
 * son CSV officiel, n'en fait pas partie. Même règle pour le serveur et l'écran (#259).
 */
export function isImportableSource(source: Pick<MarketSourceStatus, 'id' | 'access'>): boolean {
  return source.access === 'licence' || (source.access === 'import' && source.id !== 'lwin');
}

/**
 * Stockage des données de marché côté serveur :
 * - `supabase` : base persistante ;
 * - `memoire` : Supabase non configuré, données collectées en mémoire du
 *   processus (sources publiques), perdues au redémarrage ;
 * - `aucun` : ni base ni mémoire (`MARKET_MEMORY_STORE=0`), réponses vides.
 */
export type MarketStorage = 'supabase' | 'memoire' | 'aucun';

export interface MarketOverview {
  /** Faux tant que Supabase n'est pas configuré (voir `storage` : des données peuvent exister en mémoire). */
  databaseConfigured: boolean;
  /** Où vivent les données affichées ; `memoire` : afficher qu'elles sont perdues au redémarrage. */
  storage: MarketStorage;
  asOf: string;
  totals: {
    wines: number;
    vintages: number;
    eligibleVintages: number;
    observations: number;
    auctionResults12m: number;
    sourcesConfigured: number;
    sourcesTotal: number;
  };
  indices: MarketIndexSeries[];
  /**
   * Indices absents faute de vins cotés (PB-ALL toujours listé quand il n'est
   * pas publié ; les autres dès qu'ils ont au moins un vin coté) : la page
   * affiche « indice indisponible » au lieu d'un « 100 pts » (#252).
   */
  unavailableIndices: MarketIndexUnavailable[];
  topMovers: { up: MarketWine[]; down: MarketWine[] };
  latestAuctions: AuctionResult[];
  /**
   * Derniers prix observés toutes natures confondues (ventes, offres de bourse,
   * prix relevés en magasin, annonces) : `kind` dit ce que chaque prix représente.
   */
  latestPrices: AuctionResult[];
  sources: MarketSourceStatus[];
}

export interface ListMarketWinesParams {
  page?: number;
  pageSize?: number;
  /**
   * Recherche tolérante (accents, fautes). Sans `sortBy`, les résultats sont
   * classés par pertinence : nom ou alias identique, puis nom qui commence par
   * la recherche, puis qui la contient, puis similarité trigramme (#260).
   */
  search?: string;
  region?: string;
  wineType?: WineTypeCode;
  vintage?: string;
  /** Défaut `true` : seules les bouteilles ≥ 50 € sont listées. */
  eligibleOnly?: boolean;
  sortBy?: 'estimateMid' | 'trend12mPct' | 'lastSaleAt' | 'wineName' | 'vintage' | 'liquidityScore';
  sortOrder?: 'asc' | 'desc';
}

export interface ListAuctionsParams {
  page?: number;
  pageSize?: number;
  region?: string;
  /** Pays (`FR`, `ES`) : toutes ses régions de la taxonomie (`shared/regions.ts`). */
  country?: string;
  wineType?: WineTypeCode;
  sourceId?: string;
  /** ISO date (inclus). */
  from?: string;
}

/**
 * Page de `GET /market/auctions`, avec le nombre d'adjudications par région
 * (toutes pages et tous filtres confondus) pour les compteurs des onglets.
 * `null` si le décompte est indisponible (fonction SQL absente) : les onglets
 * s'affichent alors sans compteur.
 */
export interface AuctionsPage extends Paginated<AuctionResult> {
  regionCounts: Record<string, number> | null;
}

/** Étapes du pipeline d'ingestion, dans l'ordre d'exécution (docs/pipeline-donnees.md). */
export type PipelineStepName =
  | 'import'
  | 'nettoyage'
  | 'normalisation'
  | 'rapprochement'
  | 'dedoublonnage'
  | 'stockage'
  | 'journalisation';

/**
 * Journal d'une étape : éléments entrants / sortants, refus par motif, durée.
 * De `nettoyage` à `stockage` (observations de prix) : `inCount = outCount + Σ rejected`,
 * plus `details.fusionnees_dans_le_lot` au dédoublonnage (doublons fusionnés, pas refusés).
 */
export interface PipelineStepSummary {
  name: PipelineStepName;
  inCount: number;
  outCount: number;
  rejected: Record<string, number>;
  durationMs: number;
  /** Compteurs complémentaires (méthodes d'appariement, vins créés, lignes fusionnées…). */
  details?: Record<string, number>;
}

export interface SyncRunSummary {
  id: string | null;
  sourceId: string;
  status: SyncStatus;
  startedAt: string;
  finishedAt: string | null;
  itemsFetched: number;
  itemsInserted: number;
  itemsUpdated: number;
  itemsRejected: number;
  rejectionReasons: Record<string, number>;
  error: string | null;
  /** Journal par étape (`sync_runs.steps`) ; vide pour les passages antérieurs au journal. */
  steps: PipelineStepSummary[];
}

/** Ligne du gabarit d'import (docs/templates/market-observations.csv). */
export interface ImportRow {
  wine_name: string;
  producer?: string;
  vintage: string;
  region?: string;
  wine_type?: WineTypeCode;
  kind: ObservationKind;
  price: number;
  currency?: string;
  format?: string;
  /** Contenance en ml si le format n'est pas standard (sinon déduite du format). */
  volume_ml?: number;
  lot_quantity?: number;
  includes_buyer_premium?: boolean;
  /** Taux de frais acheteur TTC (par défaut), ou HT si `buyer_premium_vat_pct` est renseigné. */
  buyer_premium_pct?: number;
  /** TVA sur les frais acheteur (IVA espagnole : 21) quand le taux est publié HT. */
  buyer_premium_vat_pct?: number;
  observed_at: string;
  country?: string;
  venue?: string;
  sale_name?: string;
  lot_number?: string;
  url?: string;
  provenance?: string;
  external_ref?: string;
  /** LWIN-7 ou LWIN-11 : appariement prioritaire au référentiel. */
  lwin?: string;
  license: string;
  /** Appellation publiée (schéma canonique). */
  appellation?: string;
  /** État publié : niveau, étiquette, capsule (absents = « non renseigné »). */
  condition_ullage?: string;
  condition_label?: string;
  condition_capsule?: string;
}

export interface ImportRequest {
  sourceId: string;
  format: 'csv' | 'json';
  /** Contenu du fichier (CSV avec en-têtes du gabarit, ou tableau JSON d'ImportRow). */
  content: string;
}

export interface ImportResult extends SyncRunSummary {
  /** Lignes refusées : numéro de ligne (1 = première ligne de données) et motif. */
  errors: { line: number; reason: string }[];
}

/** Identification par code-barres (Open Food Facts, ODbL) : jamais de prix. */
export interface BarcodeLookupResult {
  code: string;
  found: boolean;
  name: string | null;
  brand: string | null;
  volumeMl: number | null;
  categories: string[];
  /** Catégorie vin / champagne reconnue. */
  isWine: boolean;
  /** Spiritueux : hors périmètre du site. */
  isSpirit: boolean;
  imageUrl: string | null;
  source: 'open-food-facts';
  license: 'ODbL';
}

// ─── Recherche de prix pour une bouteille de cave ────────────────────────────

/** `POST /market/lookup` (session requise) : bouteille telle qu'enregistrée en cave. */
export interface BottleMarketLookupRequest {
  name: string;
  vintage: string;
  barcode?: string;
  /**
   * Millésime du référentiel déjà retenu par le moteur pour cette bouteille
   * (`BottleInsight.marketMatch`) : la recherche porte alors sur ce vin, sans
   * second rapprochement par nom (un seul appariement pour la fiche, #220).
   * `null` : le moteur n'a retenu aucun vin sûr (absent ou à confirmer), la
   * recherche n'en rapproche pas d'autre. Absent : rapprochement par nom.
   */
  wineVintageId?: string | null;
}

/** Prix publié par Open Prices pour un code-barres (relevé en magasin ou ticket). */
export interface ObservedShelfPrice {
  id: string;
  price: number;
  currency: string;
  date: string;
  venue: string | null;
  city: string | null;
  country: string | null;
  discounted: boolean;
  proofType: string | null;
  url: string;
}

export type LookupSourceStatus = 'consultee' | 'non-configuree' | 'indisponible';

export interface LookupSourceResult {
  id: string;
  name: string;
  status: LookupSourceStatus;
  /** Nombre de prix ou de ventes trouvés pour cette bouteille. */
  results: number;
  note: string;
}

export interface BottleMarketLookup {
  checkedAt: string;
  query: BottleMarketLookupRequest;
  /** Référence du marché rapprochée (même vin, même millésime), avec ses ventes et offres. */
  match: MarketWineDetail | null;
  /** Prix relevés pour ce code-barres, toutes valeurs confondues (non filtrés au seuil de 50 €). */
  shelfPrices: ObservedShelfPrice[];
  sources: LookupSourceResult[];
  /** Ventes conclues trouvées toutes sources confondues. */
  salesCount: number;
  /** Explication en clair du résultat, toujours renseignée. */
  summary: string;
}

// ─── Fiche du vin (grapeminds, consultation à la demande) ────────────────────

/**
 * `GET /market/wine-profile` (session requise) : bouteille de la cave à décrire.
 * `grapemindsId` : vin choisi par le membre parmi les candidats (pas de recherche).
 */
/** Langues des fiches grapeminds acceptées (langue de l'utilisateur, `fr` par défaut). */
export const WINE_PROFILE_LANGUAGES = ['fr', 'en', 'es', 'de', 'it', 'pt'] as const;
export type WineProfileLanguage = (typeof WINE_PROFILE_LANGUAGES)[number];

export interface WineProfileRequest {
  name: string;
  vintage: string;
  appellation?: string;
  producer?: string;
  grapemindsId?: number;
  /** Langue des textes demandés à grapeminds (`lang` et `Accept-Language`), `fr` par défaut. */
  lang?: WineProfileLanguage;
}

export type WineProfileStatus = 'ok' | 'non-configure' | 'introuvable' | 'quota-epuise' | 'non-autorise' | 'indisponible';

/** `choisi` : vin désigné par le membre (paramètre `id`), sans rapprochement automatique. */
export type WineProfileConfidence = 'probable' | 'incertain' | 'choisi';

export interface WineProfileCandidate {
  id: number;
  displayName: string;
  producer: string | null;
  color: string | null;
}

/** Échelle grapeminds observée : entiers de 1 à 10. */
export interface WineFlavorProfile {
  sweetness: number | null;
  acidity: number | null;
  tannins: number | null;
  alcohol: number | null;
  body: number | null;
  finish: number | null;
}

/**
 * Fiche descriptive d'un vin issue de grapeminds, calculée à la demande et
 * jamais enregistrée (conditions grapeminds : pas de stockage permanent).
 */
export interface WineProfile {
  source: 'grapeminds';
  status: WineProfileStatus;
  /** Explication lisible du statut (jamais de secret). */
  message: string | null;
  match: {
    id: number;
    displayName: string;
    producer: string | null;
    region: string | null;
    /** Code pays ISO 3166-1 alpha-2 en minuscules (`fr`). */
    country: string | null;
    color: string | null;
    type: string | null;
    subType: string | null;
    lwin: string | null;
    confidence: WineProfileConfidence;
  } | null;
  /** Autres vins possibles (5 au plus) pour corriger un rapprochement. */
  candidates: WineProfileCandidate[];
  grapes: string[];
  description: string | null;
  tastingNotes: string | null;
  /**
   * Langue des textes (`fr` attendu). grapeminds génère ses traductions à la
   * demande : une fiche peut d'abord arriver en anglais (`en`).
   */
  contentLanguage: string | null;
  pairings: string[];
  flavorProfile: WineFlavorProfile | null;
  /**
   * Fenêtre de dégustation en années civiles (millésime + années après millésime
   * publiées par grapeminds). `generating` : contenu en cours de génération.
   */
  drinkWindow: { fromYear: number | null; toYear: number | null; statement: string | null; generating: boolean } | null;
  /** Pourquoi la fenêtre est absente ou incomplète (non millésimé, indisponible…). */
  drinkWindowNote: string | null;
  quota: { monthlyLimit: number | null; monthlyRemaining: number | null } | null;
  attribution: { label: 'Données grapeminds' | 'Datos de grapeminds'; url: 'https://grapeminds.eu' };
  fetchedAt: string;
}
