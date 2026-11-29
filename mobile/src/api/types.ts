/**
 * Types de l'API, identiques à ceux du site (`lib/api.ts`). Les types du
 * marché viennent directement du contrat partagé du backend.
 */
import type { Region } from '../../../backend/src/shared/regions';
import type { ValuationBasis } from '../../../backend/src/market-data/contract';

export type {
  AuctionResult,
  MarketIndexSeries,
  MarketObservation,
  MarketOverview,
  MarketWine,
  MarketWineDetail,
  Paginated,
  ValuationBasis,
  WineTypeCode,
} from '../../../backend/src/market-data/contract';
export type { Region };

// ─── Session ────────────────────────────────────────────────────────────────

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: 'user' | 'admin';
}

export interface AuthResult {
  accessToken: string | null;
  user: SessionUser | null;
  refreshToken?: string;
  /** Expiration (secondes epoch) du jeton Supabase ; absent pour le JWT local (7 jours). */
  expiresAt?: number;
  requiresEmailConfirmation?: boolean;
}

export interface RegisterInput {
  email: string;
  password: string;
  name: string;
  /** Déclaration de majorité (#206), obligatoire. */
  adultDeclaration: true;
  marketingConsent?: boolean;
}

// ─── Cave ───────────────────────────────────────────────────────────────────

export type ScanOutcome = 'confirmer' | 'corriger' | "s'abstenir";
export type WineColor = 'Rouge' | 'Blanc' | 'Rose' | 'Effervescent';

export interface Bottle {
  id: string;
  wineVintageId?: string | null;
  barcode?: string | null;
  nom: string;
  appellation: string;
  region: Region;
  millesime: string;
  quantite: number;
  /** Valeur déclarée par le propriétaire (0 si non renseignée). Jamais une cote. */
  valeurUnitaire: number;
  confiance: number;
  liquidite: number;
  tendance12m: number;
  addedAt: string;
  color?: WineColor | string;
  scanDecision?: ScanOutcome;
  scanDecisionReason?: string;
  scanWineId?: string;
  scanEngine?: string;
  scanCorrected?: boolean;
}

export type BottleInput = Omit<Bottle, 'id' | 'addedAt'>;

export interface CellarStats {
  totalBottles: number;
  totalReferences: number;
  totalValue: number;
  averageConfidence: number | null;
  byRegion: Record<string, number>;
}

export interface PaginatedBottles {
  items: Bottle[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface ListBottlesParams {
  page?: number;
  pageSize?: number;
  search?: string;
  region?: Region;
  sortBy?: 'addedAt' | 'valeurUnitaire' | 'nom' | 'millesime' | 'quantite';
  sortOrder?: 'asc' | 'desc';
}

// ─── Scan ───────────────────────────────────────────────────────────────────

export interface ScanDecision {
  outcome: ScanOutcome;
  reason: string;
  code: string;
  thresholdsVersion: string;
}

export interface ScanCandidate {
  wineId: string;
  name: string;
  producer: string;
  appellation: string | null;
  region: Region;
  country: string;
  match: 'exacte' | 'approchee' | 'producteur' | 'code-barres';
}

export interface ScanData {
  rawText: string;
  decision?: ScanDecision;
  wineId?: string | null;
  producer?: string | null;
  candidates?: ScanCandidate[];
  confidence: number;
  detectedDomain: string;
  detectedVintage: number | null;
  detectedAppellation: string;
  detectedRegion: Region;
  detectedQuality: string;
  scannedAt: string;
  barcode?: string | null;
  identifiedBy?: 'code-barres' | 'etiquette';
  productName?: string | null;
  outOfScope?: boolean;
  engine?: string | null;
  agingMention?: string | null;
  originLevel?: string | null;
  vintageRequired?: boolean;
  format?: { format: string | null; volumeMl: number; source: 'etiquette' | 'code-barres' } | null;
  vocabularyVersion?: string;
}

export interface ScanValuation {
  basis: ValuationBasis;
  currency: 'EUR';
  estimatedLow: number | null;
  estimatedMid: number | null;
  estimatedHigh: number | null;
  comparablesCount: number;
  sources: string[];
  asOf: string;
  insufficientReason?: string;
  format?: string;
  formatFactor?: number;
  formatAssumed?: boolean;
  pending?: boolean;
  wineId?: string;
  decision?: 'abstention' | 'indicatif' | 'confirmee';
}

export interface ScanResult {
  scanData: ScanData;
  valuation: ScanValuation;
}

/** Photo à envoyer au scan : fichier local (caméra ou galerie). */
export interface ScanImage {
  uri: string;
  mimeType: string;
  name: string;
}

// ─── Insights ───────────────────────────────────────────────────────────────

export type RecommendationAction = 'boire' | 'garder' | 'vendre';
export type RecommendationHorizon = 'ce-trimestre' | '12-mois' | 'long-terme';

export interface DrinkWindow {
  from: number;
  to: number;
  status: 'en-garde' | 'apogee' | 'a-boire' | 'depassee';
  position: number;
  label: string;
}

export interface RecommendationItem {
  bottleId: string;
  nom: string;
  millesime: string;
  region: string;
  quantite: number;
  valeurUnitaire: number;
  marketMidEur: number | null;
  action: RecommendationAction;
  horizon: RecommendationHorizon;
  reasons: string[];
  drinkWindow?: DrinkWindow;
  marketplacePath?: string;
}

export interface CellarRecommendations {
  asOf: string;
  summary: Record<RecommendationAction, number> & {
    produitVenteEstime: number | null;
    ventesSansCote: number;
  };
  items: RecommendationItem[];
}

export interface BottleMarketMatch {
  wineId: string;
  wineVintageId: string;
  wineName: string;
  vintage: string;
  method: 'exact' | 'alias' | 'trigram';
  confidence: number;
  status: 'certain' | 'a-confirmer';
}

export interface ComparableSale {
  source: string;
  priceEur: number;
  normalizedPriceEur: number;
  saleDate: string;
  format: string;
  weight: number;
  provenance?: string;
  reference?: string;
}

export interface BottleInsight {
  bottle: Bottle;
  marketMatch: BottleMarketMatch | null;
  valuation: {
    basis: ValuationBasis;
    status: 'valide' | 'donnees-insuffisantes' | 'suspendue';
    statusReason?: string;
    currency: 'EUR';
    estimatedLow: number | null;
    estimatedMid: number | null;
    estimatedHigh: number | null;
    sources: string[];
    asOf: string;
    comparablesUsed: ComparableSale[];
    stats: {
      comparablesCount: number;
      sourcesCount: number;
      dispersionRatio: number | null;
      medianAgeDays: number | null;
    };
    insufficientReason?: string;
  };
  confidence: { score: number; level: 'eleve' | 'moyen' | 'faible'; reasons: string[] };
  authenticity: {
    verdict: 'ok' | 'a-verifier' | 'suspect';
    riskScore: number;
    flags: { code: string; severity: string; message: string }[];
  };
  recommendation: {
    action: RecommendationAction;
    horizon: RecommendationHorizon;
    reasons: string[];
    drinkWindow?: DrinkWindow;
    marketplacePath?: string;
  };
}

export interface ValuationVersion {
  version: number;
  bottleId: string;
  recordedAt: string;
  lastConfirmedAt: string;
  inputsHash: string;
  evidenceHash: string;
  basis: string;
  estimatedLow: number;
  estimatedMid: number;
  estimatedHigh: number;
  conditionMultiplier: number;
  sources: string[];
  comparableRefs: string[];
  fallbackReason?: string;
}

// ─── Analytique, alertes, rapports ──────────────────────────────────────────

export interface PositionAnalytics {
  bottleId: string;
  nom: string;
  millesime: string;
  region: string;
  quantite: number;
  caveValueEur: number;
  marketValueEur: number | null;
  latentGainEur: number | null;
  latentGainPct: number | null;
  basis: ValuationBasis;
  confidenceScore: number;
}

export interface PortfolioAnalytics {
  asOf: string;
  coverage: {
    bottlesWithMarketValue: number;
    bottlesWithoutMarketValue: number;
    referencesWithMarketValue: number;
    referencesWithoutMarketValue: number;
  };
  roi: {
    caveValueEur: number;
    marketValueEur: number | null;
    comparedCaveValueEur: number;
    comparedMarketValueEur: number;
    latentGainEur: number | null;
    latentGainPct: number | null;
    topGainers: PositionAnalytics[];
    topLosers: PositionAnalytics[];
  };
  volatility: {
    weightedStdDevPct: number | null;
    level: 'faible' | 'moderee' | 'elevee' | null;
    explanation: string;
  };
  liquidity: {
    weightedScore: number | null;
    breakdownPct: { haute: number; moyenne: number; faible: number } | null;
    referencesWithoutLiquidity: number;
  };
  confidence: {
    averageScore: number | null;
    level: 'eleve' | 'moyen' | 'faible' | null;
  };
  diversification: {
    byRegionPct: Record<string, number>;
    byColorPct: Record<string, number>;
    byDecadePct: Record<string, number>;
    score: number;
    level: 'faible' | 'moyenne' | 'bonne';
    weighting: 'valeur-declaree' | 'quantite';
  };
}

export type AlertType = 'apogee-atteinte' | 'apogee-depassee' | 'pic-de-valeur' | 'tendance-baissiere' | 'incoherence';
export type AlertSeverity = 'info' | 'opportunite' | 'attention' | 'critique';

export interface CellarAlert {
  id: string;
  type: AlertType;
  severity: AlertSeverity;
  bottleId: string;
  nom: string;
  millesime: string;
  message: string;
  suggestedAction: string;
}

export interface CellarAlerts {
  asOf: string;
  summary: Record<AlertSeverity, number>;
  items: CellarAlert[];
}

export type ReportStatus = 'auto' | 'en-attente-expert' | 'certifie-expert' | 'rejete-expert';

export interface ReportLine {
  bottleId: string;
  nom: string;
  millesime: string;
  region: string;
  quantite: number;
  valeurUnitaireMarche: number | null;
  basis: string;
  confidenceLevel: 'eleve' | 'moyen' | 'faible';
  authenticityVerdict: string;
}

export interface ValuationReport {
  id: string;
  createdAt: string;
  requestedById: string;
  requestedByEmail: string;
  lines: ReportLine[];
  totalMarketValue: number;
  expertThreshold: number;
  status: ReportStatus;
  review?: {
    expertName: string;
    accreditation: string;
    decision: 'certifie' | 'rejete';
    comment?: string;
    signedAt: string;
  };
  signatureValid?: boolean | null;
}
