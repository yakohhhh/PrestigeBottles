/**
 * API client for the NestJS backend.
 */

import type { Region } from '@/backend/src/shared/regions';
import type { BottleCondition, BottleFormatCode } from '@/backend/src/shared/types';
import { getApiBase } from './api-base';
import { notifyDataChanged } from './realtime/invalidation';
import type {
  BottleMarketLookup,
  BottleMarketLookupRequest,
  AuctionsPage,
  ImportRequest,
  ImportResult,
  ListAuctionsParams,
  ListMarketWinesParams,
  MarketOverview,
  MarketSourceStatus,
  MarketWine,
  MarketWineDetail,
  Paginated,
  SyncRunSummary,
  ValuationBasis,
  WineProfile,
  WineProfileLanguage,
  WineTypeCode,
} from '@/backend/src/market-data/contract';

export type {
  AuctionResult,
  AuctionsPage,
  BottleMarketLookup,
  BottleMarketLookupRequest,
  ExplainableEstimate,
  ExplainableEstimateBasis,
  LookupSourceResult,
  ObservedShelfPrice,
  ImportRequest,
  ImportResult,
  ListAuctionsParams,
  ListMarketWinesParams,
  MarketIndexSeries,
  MarketIndexUnavailable,
  MarketObservation,
  MarketOverview,
  MarketSourceStatus,
  MarketWine,
  MarketWineDetail,
  ObservationKind,
  Paginated,
  PipelineStepSummary,
  SyncRunSummary,
  SyncStatus,
  ValuationBasis,
  ValuationPoint,
  WineFlavorProfile,
  WineProfile,
  WineProfileCandidate,
  WineProfileConfidence,
  WineProfileLanguage,
  WineProfileStatus,
  WineTypeCode,
} from '@/backend/src/market-data/contract';
export { LWIN_ATTRIBUTION, type SourceAttribution } from '@/backend/src/market-data/contract';
// Liquidité et tendance calculées sur les ventes (#258) : types seulement, le calcul reste côté serveur.
import type { MarketLiquidity, MarketTrend as SalesTrend } from '@/backend/src/market/liquidity';
export type { MarketLiquidity, SalesTrend };

const API_BASE = getApiBase();

/** Prix plancher du site : seules les bouteilles de vin et champagne ≥ 50 € sont listées. */
export const MIN_PRICE_EUR = 50;

/** Erreur HTTP de l'API : le statut permet de distinguer 401/403/404 des pannes. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    /** Corps JSON de l'erreur quand il existe (ex. erreurs de validation). */
    readonly body?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

function errorMessage(body: unknown, fallback: string): string {
  if (body && typeof body === 'object' && 'message' in body) {
    const message = (body as { message: unknown }).message;
    if (Array.isArray(message) && typeof message[0] === 'string') return message[0];
    if (typeof message === 'string' && message.trim()) return message;
  }
  return fallback;
}

/** Erreur typée à partir d'une réponse en échec (message du backend s'il existe). */
async function toApiError(res: Response, fallback: string): Promise<ApiError> {
  const body = await res.json().catch(() => undefined);
  return new ApiError(res.status, errorMessage(body, fallback), body);
}

/** Appel JSON vers le backend (proxy same-origin, cookie de session HttpOnly). */
async function requestJson<T>(path: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const { json, headers, ...rest } = init;
  const res = await fetch(`${API_BASE}${path}`, {
    ...rest,
    headers: json === undefined ? headers : { 'Content-Type': 'application/json', ...headers },
    body: json === undefined ? rest.body : JSON.stringify(json),
  });
  if (!res.ok) throw await toApiError(res, `Requête ${path} refusée (${res.status})`);
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

export type { Region };
export type MarketTrend = 'up' | 'down' | 'stable';

export interface Bottle {
  id: string;
  /** Lien vers le référentiel marché (`wine_vintages`) quand la bouteille a été rapprochée. */
  wineVintageId?: string | null;
  /** Code EAN lu au scan : sert à retrouver les prix observés. */
  barcode?: string | null;
  nom: string;
  appellation: string;
  region: Region;
  millesime: string;
  quantite: number;
  /**
   * Valeur déclarée par le propriétaire (prix d'achat ou estimation
   * personnelle), 0 si non renseignée. Jamais une cote de marché.
   */
  valeurUnitaire: number;
  /** Score 0-100 saisi ; 0 = inconnu. */
  confiance: number;
  /**
   * Liquidité et tendance saisies (anciennes saisies, 0 = inconnue) : conservées
   * pour l'API mais plus affichées ni utilisées (#258). La liquidité et la
   * tendance montrées viennent des ventes (`MarketLiquidity`, `SalesTrend`).
   */
  liquidite: number;
  tendance12m: number;
  addedAt: string;
  color?: string;
  /** État et provenance (#71). */
  condition?: BottleCondition;
  /** Format (absent = 75 cl) : la cote est multipliée par son facteur (#256). */
  format?: BottleFormatCode;
  /** Emplacement en cave, texte libre (#256). */
  emplacement?: string;
  /** Trace du scan (#209) : décision affichée avant l'ajout et sa raison. */
  scanDecision?: ScanOutcome;
  scanDecisionReason?: string;
  scanWineId?: string;
  scanEngine?: string;
  /** L'utilisateur a modifié la proposition du scan. */
  scanCorrected?: boolean;
}

/** Décision du scan (#209) : confirmer, corriger ou s'abstenir, avec sa raison. */
export type ScanOutcome = 'confirmer' | 'corriger' | "s'abstenir";

export interface ScanDecision {
  outcome: ScanOutcome;
  reason: string;
  code: string;
  thresholdsVersion: string;
}

/** Cuvée candidate du référentiel ; sa cote n'est demandée qu'après le choix. */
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
  /** Vin du référentiel confirmé (slug), null si aucun ou cuvée à choisir. */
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
  /** Code EAN lu sur la photo. */
  barcode?: string | null;
  /** Identification par code-barres (Open Food Facts) ou par lecture de l'étiquette. */
  identifiedBy?: 'code-barres' | 'etiquette';
  productName?: string | null;
  /** Spiritueux reconnu : hors périmètre du site. */
  outOfScope?: boolean;
  /** Moteur de lecture : `tesseract` ou `ollama:<modèle>` ; null si aucun n'a pu lire. */
  engine?: string | null;
  /** Mention de vieillissement espagnole (Crianza, Reserva, Gran Reserva…). */
  agingMention?: string | null;
  /** Niveau d'origine lu (DO, DOCa, VP, VC, IGP, AOP). */
  originLevel?: string | null;
  /** Crianza, Reserva ou Gran Reserva sans millésime lisible : millésime à saisir, jamais « NV » (Joven, Roble : non). */
  vintageRequired?: boolean;
  /** Contenance lue ; null si absente (cote pour 75 cl). */
  format?: { format: string | null; volumeMl: number; source: 'etiquette' | 'code-barres' } | null;
  vocabularyVersion?: string;
}

/** Base d'une cote : ventes comparables conclues, ou données insuffisantes (aucun chiffre). */
export type MarketValuationBasis = ValuationBasis;

/**
 * Cote de marché jointe à un scan, issue uniquement des ventes comparables
 * conclues. `donnees-insuffisantes` : aucun montant (null).
 */
export interface ScanValuation {
  basis: MarketValuationBasis;
  currency: 'EUR';
  estimatedLow: number | null;
  estimatedMid: number | null;
  estimatedHigh: number | null;
  comparablesCount: number;
  sources: string[];
  asOf: string;
  insufficientReason?: string;
  /** Format auquel s'applique la cote (`bouteille`, `magnum`…) et son facteur 75 cl. */
  format?: string;
  formatFactor?: number;
  /** Format non lu : cote donnée pour une bouteille de 75 cl. */
  formatAssumed?: boolean;
  /** Cote non calculée tant que la cuvée n'est pas choisie ou le millésime saisi. */
  pending?: boolean;
  wineId?: string;
  /** Décision de la cote (#70) : `indicatif` = à confirmer par une expertise. */
  decision?: "abstention" | "indicatif" | "confirmee";
}

export interface ScanResult {
  scanData: ScanData;
  valuation: ScanValuation;
}

export interface CellarStats {
  totalBottles: number;
  totalReferences: number;
  /** Somme des valeurs déclarées. */
  totalValue: number;
  /** Moyenne des confiances renseignées ; null si aucune. */
  averageConfidence: number | null;
  byRegion: Record<string, number>;
}

// ─── Bottles ──────────────────────────────────────────────────────────────────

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
  color?: string;
  millesime?: string;
  priceMin?: number;
  priceMax?: number;
  sortBy?: 'addedAt' | 'valeurUnitaire' | 'nom' | 'millesime' | 'quantite';
  sortOrder?: 'asc' | 'desc';
}

/** Liste paginée + filtres/tri côté serveur. */
export async function fetchBottlesPage(params: ListBottlesParams = {}): Promise<PaginatedBottles> {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') {
      query.set(key, String(value));
    }
  }
  const serialized = query.toString();
  const suffix = serialized ? `?${serialized}` : '';
  const res = await fetch(`${API_BASE}/bottles${suffix}`);
  if (!res.ok) throw await toApiError(res, `Failed to fetch bottles: ${res.status}`);
  return res.json();
}

/** Récupère toutes les bouteilles (pages agrégées) pour les vues existantes. */
export async function fetchBottles(): Promise<Bottle[]> {
  const first = await fetchBottlesPage({ page: 1, pageSize: 100 });
  const items = [...first.items];
  for (let page = 2; page <= first.totalPages; page++) {
    const next = await fetchBottlesPage({ page, pageSize: 100 });
    items.push(...next.items);
  }
  return items;
}

export async function fetchBottleById(id: string): Promise<Bottle> {
  const res = await fetch(`${API_BASE}/bottles/${id}`);
  if (!res.ok) throw await toApiError(res, `Failed to fetch bottle: ${res.status}`);
  return res.json();
}

export async function updateBottle(
  id: string,
  data: Partial<Omit<Bottle, 'id' | 'addedAt'>>,
): Promise<Bottle> {
  const res = await fetch(`${API_BASE}/bottles/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!res.ok) throw await toApiError(res, `Failed to update bottle: ${res.status}`);
  const bottle: Bottle = await res.json();
  notifyDataChanged('cellar');
  return bottle;
}

export async function fetchCellarStats(): Promise<CellarStats> {
  const res = await fetch(`${API_BASE}/bottles/stats`);
  if (!res.ok) throw await toApiError(res, `Failed to fetch stats: ${res.status}`);
  return res.json();
}

export async function deleteBottle(id: string): Promise<void> {
  const res = await fetch(`${API_BASE}/bottles/${id}`, { method: 'DELETE' });
  if (!res.ok) throw await toApiError(res, `Failed to delete bottle: ${res.status}`);
  notifyDataChanged('cellar');
}

/** Région déduite du référentiel pour une saisie à la main (#256) ; `region: null` si rien n'est reconnu. */
export interface RegionHint {
  region: Region | null;
  source: 'vin' | 'domaine' | 'appellation' | null;
}

export function fetchRegionHint(nom: string, appellation = ''): Promise<RegionHint> {
  const query = new URLSearchParams({ nom: nom.trim().slice(0, 200) });
  if (appellation.trim()) query.set('appellation', appellation.trim().slice(0, 200));
  return requestJson(`/bottles/region-hint?${query.toString()}`);
}

export async function createBottle(data: Omit<Bottle, 'id' | 'addedAt'>): Promise<Bottle> {
  const res = await fetch(`${API_BASE}/bottles`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!res.ok) throw await toApiError(res, `Failed to create bottle: ${res.status}`);
  const bottle: Bottle = await res.json();
  notifyDataChanged('cellar');
  return bottle;
}

// ─── Catalogue produits (#26) ─────────────────────────────────────────────────

export interface ProductCategory {
  id: string;
  name: string;
  slug: string;
  image?: string;
  /** `null` pour une catégorie racine. */
  parentId: string | null;
}

export interface Product {
  id: string;
  name: string;
  slug: string;
  description: string;
  /** Prix TTC en euros. */
  price: number;
  compareAtPrice?: number;
  images: string[];
  /** Slug de la catégorie racine. */
  category: string;
  subcategory?: string;
  brand: string;
  /** Contenance en millilitres. */
  volume: number;
  alcoholPercentage: number;
  /** Millésime sur 4 chiffres ou `NV`. */
  vintage: string;
  region: Region;
  stock: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PaginatedProducts {
  items: Product[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface ListProductsParams {
  page?: number;
  pageSize?: number;
  search?: string;
  /** Slug d'une catégorie racine ou d'une sous-catégorie. */
  category?: string;
  brand?: string;
  region?: Region;
  vintage?: string;
  priceMin?: number;
  priceMax?: number;
  inStock?: boolean;
  sortBy?: 'createdAt' | 'price' | 'name' | 'vintage';
  sortOrder?: 'asc' | 'desc';
}

/** Données d'une référence : le slug est généré depuis le nom et le millésime s'il est absent. */
export type ProductInput = Omit<Product, 'id' | 'slug' | 'images' | 'isActive' | 'createdAt' | 'updatedAt'> & {
  slug?: string;
  images?: string[];
  isActive?: boolean;
};

/** `null` retire un champ facultatif (prix barré, sous-catégorie). */
export type ProductUpdate = Partial<Omit<ProductInput, 'compareAtPrice' | 'subcategory'>> & {
  compareAtPrice?: number | null;
  subcategory?: string | null;
};

export function queryString(params: object): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') query.set(key, String(value));
  }
  // URLSearchParams.size n'existe pas sur les navigateurs antérieurs à 2023.
  const serialized = query.toString();
  return serialized ? `?${serialized}` : '';
}

/** Catalogue public : références actives, paginées, filtrées et triées côté serveur. */
export async function fetchProducts(params: ListProductsParams = {}): Promise<PaginatedProducts> {
  const res = await fetch(`${API_BASE}/products${queryString(params)}`);
  if (!res.ok) throw await toApiError(res, `Failed to fetch products: ${res.status}`);
  return res.json();
}

/** Fiche produit par slug (ou par id). */
export async function fetchProduct(idOrSlug: string): Promise<Product> {
  const res = await fetch(`${API_BASE}/products/${encodeURIComponent(idOrSlug)}`);
  if (!res.ok) throw await toApiError(res, `Failed to fetch product: ${res.status}`);
  return res.json();
}

export async function fetchProductCategories(): Promise<ProductCategory[]> {
  const res = await fetch(`${API_BASE}/categories`);
  if (!res.ok) throw await toApiError(res, `Failed to fetch categories: ${res.status}`);
  return res.json();
}

/** Administration : catalogue complet, références inactives comprises. */
export async function fetchAdminProducts(params: ListProductsParams = {}): Promise<PaginatedProducts> {
  const res = await fetch(`${API_BASE}/admin/products${queryString(params)}`);
  if (!res.ok) throw await toApiError(res, `Failed to fetch admin products: ${res.status}`);
  return res.json();
}

function assertEligiblePrice(price: number | undefined) {
  if (price !== undefined && !(price >= MIN_PRICE_EUR)) {
    throw new ApiError(400, `Le prix doit être d'au moins ${MIN_PRICE_EUR} €.`);
  }
}

export async function createProduct(data: ProductInput): Promise<Product> {
  assertEligiblePrice(data.price);
  const res = await fetch(`${API_BASE}/products`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!res.ok) throw await toApiError(res, `Failed to create product: ${res.status}`);
  return res.json();
}

export async function updateProduct(id: string, data: ProductUpdate): Promise<Product> {
  assertEligiblePrice(data.price);
  const res = await fetch(`${API_BASE}/products/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!res.ok) throw await toApiError(res, `Failed to update product: ${res.status}`);
  return res.json();
}

export async function deleteProduct(id: string): Promise<void> {
  const res = await fetch(`${API_BASE}/products/${encodeURIComponent(id)}`, { method: 'DELETE' });
  if (!res.ok) throw await toApiError(res, `Failed to delete product: ${res.status}`);
}

// ─── Insights (valorisation marché, confiance, authenticité, reco) ───────────

export type RecommendationAction = 'boire' | 'garder' | 'vendre';

export interface RecommendationItem {
  bottleId: string;
  nom: string;
  millesime: string;
  region: string;
  quantite: number;
  /** Valeur déclarée (0 si non renseignée). */
  valeurUnitaire: number;
  /** Cote de marché unitaire, null si données insuffisantes. */
  marketMidEur: number | null;
  action: RecommendationAction;
  horizon: 'ce-trimestre' | '12-mois' | 'long-terme';
  reasons: string[];
  /** Fenêtre de dégustation sourcée (#79) ; absente quand aucune source ne la publie. */
  drinkWindow?: DrinkWindow;
}

export interface DrinkWindow {
  from: number;
  to: number;
  status: 'en-garde' | 'apogee' | 'a-boire' | 'depassee';
  position: number;
  label: string;
  /** Source de la fenêtre, toujours citée (#79). */
  source: string;
}

export interface CellarRecommendations {
  asOf: string;
  summary: Record<RecommendationAction, number> & {
    /** Produit des ventes recommandées à la cote de marché (références cotées) ; null si aucune. */
    produitVenteEstime: number | null;
    /** Ventes recommandées sans cote (données insuffisantes). */
    ventesSansCote: number;
    /** Références sans recommandation : fenêtre de dégustation inconnue et aucune règle de marché (#79). */
    sansRecommandation: number;
    /** Références suspectes, à faire vérifier : aucun conseil (#73, #79). */
    aVerifier: number;
  };
  items: RecommendationItem[];
}

/**
 * État du rapprochement (#254) : `certain` (nom ou alias), `a-confirmer`
 * (similarité approchée, sans décision), `confirme` / `infirme` (décision du
 * membre, enregistrée avec la bouteille). Seuls `certain` et `confirme`
 * portent une cote.
 */
export type MarketMatchStatus = 'certain' | 'a-confirmer' | 'confirme' | 'infirme';

/**
 * Millésime du référentiel retenu par le moteur pour la bouteille : celui dont
 * les ventes font la cote, et dont la fiche affiche le marché (un seul
 * appariement, #220). `a-confirmer` : similarité approchée, à faire confirmer
 * par le membre avant de présenter ce vin comme le sien.
 */
export interface BottleMarketMatch {
  wineId: string;
  wineVintageId: string;
  wineName: string;
  vintage: string;
  method: 'exact' | 'alias' | 'trigram';
  confidence: number;
  status: MarketMatchStatus;
}

export interface BottleInsight {
  bottle: Bottle;
  /** null : aucun vin du référentiel ne correspond sans ambiguïté. */
  marketMatch: BottleMarketMatch | null;
  valuation: {
    basis: MarketValuationBasis;
    /** `rapprochement-a-confirmer` : vin proposé ni confirmé ni accepté, aucune cote attribuée (#254). */
    status: 'valide' | 'donnees-insuffisantes' | 'suspendue' | 'rapprochement-a-confirmer';
    statusReason?: string;
    currency: 'EUR';
    estimatedLow: number | null;
    estimatedMid: number | null;
    estimatedHigh: number | null;
    sources: string[];
    asOf: string;
    comparablesUsed: {
      source: string;
      priceEur: number;
      normalizedPriceEur: number;
      saleDate: string;
      format: string;
      weight: number;
      provenance?: string;
      reference?: string;
    }[];
    stats: {
      comparablesCount: number;
      sourcesCount: number;
      dispersionRatio: number | null;
      medianAgeDays: number | null;
    };
    /** Présent si données insuffisantes : pourquoi aucune cote n'est publiée. */
    insufficientReason?: string;
    /** Liquidité calculée sur les ventes du vin (36 mois, #258) ; score null si inconnue. */
    liquidity: MarketLiquidity;
    /** Tendance 12 mois issue des ventes (#258) ; `pct` null si trop peu de ventes. */
    trend12m: SalesTrend;
  };
  confidence: { score: number; level: 'eleve' | 'moyen' | 'faible'; reasons: string[] };
  authenticity: {
    verdict: 'ok' | 'a-verifier' | 'suspect';
    riskScore: number;
    flags: { code: string; severity: string; message: string }[];
  };
  /** null : aucune recommandation (bouteille suspecte ou fenêtre de dégustation inconnue, #79). */
  recommendation: {
    action: RecommendationAction;
    horizon: 'ce-trimestre' | '12-mois' | 'long-terme';
    reasons: string[];
    drinkWindow?: DrinkWindow;
  } | null;
}

/** Une page des valorisations de la cave, calculées côté serveur (#257). */
export interface CellarInsightsPage {
  items: BottleInsight[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

/** Taille de page des valorisations de la cave (au plus 100 côté serveur). */
export const CELLAR_INSIGHTS_PAGE_SIZE = 50;

export function fetchCellarInsights(page = 1, pageSize = CELLAR_INSIGHTS_PAGE_SIZE): Promise<CellarInsightsPage> {
  return requestJson(`/insights/bottles?page=${page}&pageSize=${pageSize}`);
}

/**
 * « C'est bien ce vin » / « Ce n'est pas ce vin » (#254) : décision enregistrée
 * avec la bouteille, renvoie la valorisation recalculée.
 */
export async function decideMarketMatch(
  bottleId: string,
  wineVintageId: string,
  decision: 'confirmer' | 'infirmer',
): Promise<BottleInsight> {
  const insight = await requestJson<BottleInsight>(`/insights/bottles/${encodeURIComponent(bottleId)}/market-match`, {
    method: 'PUT',
    json: { wineVintageId, decision },
  });
  notifyDataChanged('cellar');
  return insight;
}

export async function fetchBottleInsight(id: string): Promise<BottleInsight> {
  const res = await fetch(`${API_BASE}/insights/bottles/${id}`);
  if (!res.ok) throw await toApiError(res, `Failed to fetch insight: ${res.status}`);
  return res.json();
}

export async function fetchRecommendations(): Promise<CellarRecommendations> {
  const res = await fetch(`${API_BASE}/insights/recommendations`);
  if (!res.ok) throw await toApiError(res, `Failed to fetch recommendations: ${res.status}`);
  return res.json();
}

// ─── OCR / Scan ───────────────────────────────────────────────────────────────

/**
 * Message en français d'un scan refusé (#255). 413 : refus de taille, parfois
 * émis par la plateforme avant le serveur, en anglais (« Payload Too Large »).
 * Les messages du serveur en français sont gardés (HEIC illisible…), pas ceux
 * des validateurs Nest en anglais.
 */
async function scanErrorMessage(res: Response): Promise<string> {
  if (res.status === 413) {
    return "Photo trop lourde pour l'envoi : reprenez-la en plus basse résolution ou faites une capture d'écran de l'étiquette.";
  }
  const body = await res.json().catch(() => undefined);
  const message = errorMessage(body, '');
  if (res.status === 400 && message && !/^validation failed/i.test(message)) return message;
  if (res.status === 400) return "Photo refusée : envoyez une image JPG, PNG, WebP ou HEIC de moins de 4 Mo.";
  if (res.status === 401 || res.status === 403) return 'Session expirée : reconnectez-vous, puis relancez le scan.';
  return `Le scan a échoué (erreur ${res.status}) : réessayez dans un instant.`;
}

/**
 * Scan a wine label image and get back OCR + valuation data.
 * Returns the scan result WITHOUT saving the bottle.
 */
export async function scanLabel(imageFile: File): Promise<ScanResult> {
  const form = new FormData();
  form.append('image', imageFile);
  const res = await fetch(`${API_BASE}/ocr/scan`, { method: 'POST', body: form });
  if (!res.ok) throw new Error(await scanErrorMessage(res));
  // Le backend (Nest et embarqué) enveloppe le résultat : { success, message, scanResult, timestamp }.
  const body = (await res.json()) as { scanResult?: ScanResult } & Partial<ScanResult>;
  const result = body.scanResult ?? (body.scanData && body.valuation ? (body as ScanResult) : undefined);
  if (!result?.scanData || !result.valuation) throw new Error('Réponse du scan invalide : aucune étiquette exploitable');
  return result;
}

/**
 * Cote d'une cuvée choisie ou validée après le scan (#209), par l'identifiant
 * du vin (slug du référentiel), le millésime et le format lu.
 */
export async function fetchScanQuote(wineId: string, millesime: string, format?: string | null): Promise<ScanValuation> {
  const params = new URLSearchParams({ wineId, millesime });
  if (format) params.set('format', format);
  const res = await fetch(`${API_BASE}/ocr/cote?${params.toString()}`);
  if (!res.ok) throw await toApiError(res, `Cote indisponible (${res.status})`);
  return res.json();
}

// ─── Historique de valorisation d'une bouteille (#72) ────────────────────────

export interface ValuationVersion {
  version: number;
  bottleId: string;
  /** Première émission de cette version. */
  recordedAt: string;
  /** Dernière fois que cette version a été recalculée à l'identique. */
  lastConfirmedAt: string;
  inputsHash: string;
  evidenceHash: string;
  /** Seules les cotes issues de ventes comparables sont archivées. */
  basis: string;
  estimatedLow: number;
  estimatedMid: number;
  estimatedHigh: number;
  conditionMultiplier: number;
  sources: string[];
  comparableRefs: string[];
  fallbackReason?: string;
}

export function fetchValuationHistory(bottleId: string): Promise<ValuationVersion[]> {
  return requestJson(`/insights/bottles/${encodeURIComponent(bottleId)}/valuations`);
}

/** Historiques de plusieurs bouteilles en une requête (#257), au plus {@link MAX_HISTORY_BOTTLES}. */
export const MAX_HISTORY_BOTTLES = 100;

export function fetchValuationHistories(bottleIds: readonly string[]): Promise<Record<string, ValuationVersion[]>> {
  if (bottleIds.length === 0) return Promise.resolve({});
  return requestJson(`/insights/valuations?ids=${bottleIds.map(encodeURIComponent).join(',')}`);
}

// ─── Analytique du portefeuille (#80) ────────────────────────────────────────

export interface PositionAnalytics {
  bottleId: string;
  nom: string;
  millesime: string;
  region: string;
  quantite: number;
  /** Valeur déclarée × quantité. */
  caveValueEur: number;
  /** Cote de marché × quantité ; null si données insuffisantes. */
  marketValueEur: number | null;
  /** Plus-value latente : seulement avec une cote ET une valeur déclarée. */
  latentGainEur: number | null;
  latentGainPct: number | null;
  basis: MarketValuationBasis;
  confidenceScore: number;
  /** Rapprochement à confirmer : aucune cote attribuée (#254). Infirmé : sans cote, pas « à confirmer ». */
  matchToConfirm: boolean;
  /** Liquidité calculée sur les ventes du vin (#258) ; inconnue sous 3 ventes distinctes ou rapprochement à confirmer. */
  liquidity: MarketLiquidity;
  /** Tendance 12 mois issue des ventes (#258). */
  trend12m: SalesTrend;
}

export interface PortfolioCoverage {
  /** Bouteilles (quantités) cotées sur des ventes comparables. */
  bottlesWithMarketValue: number;
  /** Bouteilles sans cote : données insuffisantes (ou valorisation suspendue, ou rapprochement infirmé). */
  bottlesWithoutMarketValue: number;
  referencesWithMarketValue: number;
  referencesWithoutMarketValue: number;
  /** Bouteilles dont le rapprochement est à confirmer : comptées à part, hors valeur de marché (#254). */
  bottlesToConfirm: number;
  referencesToConfirm: number;
}

export interface PortfolioAnalytics {
  asOf: string;
  coverage: PortfolioCoverage;
  /** Une position par référence de la cave (#258) : liquidité, tendance et confiance calculées. */
  positions: PositionAnalytics[];
  roi: {
    /** Somme des valeurs déclarées. */
    caveValueEur: number;
    /** Somme des cotes des seules bouteilles cotées ; null si aucune. */
    marketValueEur: number | null;
    /** Valeur déclarée des positions comparables (cotées et valeur déclarée > 0). */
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
    /** Liquidité moyenne (0-100) des bouteilles dont le vin a des ventes sur 36 mois, par quantité ; null sinon. */
    weightedScore: number | null;
    breakdownPct: { haute: number; moyenne: number; faible: number } | null;
    referencesWithoutLiquidity: number;
  };
  confidence: {
    /** Confiance basée données (ventes comparables), pondérée par les quantités. */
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

export function fetchPortfolioAnalytics(): Promise<PortfolioAnalytics> {
  return requestJson('/analytics/portfolio');
}

// ─── Alertes de la cave (#82) ────────────────────────────────────────────────

export type AlertType =
  | 'pic-de-valeur'
  | 'tendance-baissiere'
  | 'incoherence';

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

export function fetchAlerts(): Promise<CellarAlerts> {
  return requestJson('/alerts');
}

// ─── Rapports de valorisation (#78) ──────────────────────────────────────────

export type ReportStatus = 'auto' | 'en-attente-expert' | 'certifie-expert' | 'rejete-expert';

export interface ReportLine {
  bottleId: string;
  nom: string;
  millesime: string;
  region: string;
  quantite: number;
  /** Valorisation marché unitaire (mid), null si suspendue, sans cote ou rapprochement à confirmer. */
  valeurUnitaireMarche: number | null;
  basis: string;
  confidenceLevel: 'eleve' | 'moyen' | 'faible';
  authenticityVerdict: string;
  /** État du rapprochement avec le référentiel (#254). */
  matchStatus?: MarketMatchStatus;
}

export interface ExpertReview {
  expertId: string;
  expertName: string;
  expertEmail: string;
  accreditation: string;
  decision: 'certifie' | 'rejete';
  comment?: string;
  signedAt: string;
  signatureHash: string;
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
  review?: ExpertReview;
  /** Présent sur le détail : validité du sceau serveur, null sans revue. */
  signatureValid?: boolean | null;
}

export function fetchReports(): Promise<ValuationReport[]> {
  return requestJson('/reports');
}

export function fetchReport(id: string): Promise<ValuationReport> {
  return requestJson(`/reports/${encodeURIComponent(id)}`);
}

export async function createReport(): Promise<ValuationReport> {
  const report = await requestJson<ValuationReport>('/reports', { method: 'POST' });
  notifyDataChanged('reports');
  return report;
}

// ─── Données de marché (contrat backend/src/market-data/contract.ts) ─────────

export function fetchMarketOverview(): Promise<MarketOverview> {
  return requestJson('/market/overview');
}

export function fetchMarketWines(params: ListMarketWinesParams = {}): Promise<Paginated<MarketWine>> {
  return requestJson(`/market/wines${queryString(params)}`);
}

export function fetchMarketWine(wineVintageId: string): Promise<MarketWineDetail> {
  return requestJson(`/market/wines/${encodeURIComponent(wineVintageId)}`);
}

export function fetchAuctions(params: ListAuctionsParams = {}): Promise<AuctionsPage> {
  return requestJson(`/market/auctions${queryString(params)}`);
}

export function fetchMarketSources(): Promise<MarketSourceStatus[]> {
  return requestJson('/market/sources');
}

/** Administration : sources avec le message d'erreur complet (#253). */
export function fetchMarketSourceDetails(): Promise<MarketSourceStatus[]> {
  return requestJson('/market/sources/details');
}

/** Administration : derniers passages de synchronisation, toutes sources. */
export function fetchSyncRuns(): Promise<SyncRunSummary[]> {
  return requestJson('/market/sync-runs');
}

/** Administration : synchronise une source (ou toutes sans `sourceId`). */
export async function triggerMarketSync(sourceId?: string): Promise<SyncRunSummary[]> {
  const runs = await requestJson<SyncRunSummary[]>('/market/sync', { method: 'POST', json: sourceId ? { sourceId } : {} });
  notifyDataChanged('market-sync');
  return runs;
}

/**
 * Ventes et prix connus pour une bouteille de cave : référentiel du marché,
 * prix relevés pour son code-barres, sources consultées et explication.
 */
export function lookupBottleMarket(request: BottleMarketLookupRequest): Promise<BottleMarketLookup> {
  return requestJson<BottleMarketLookup>('/market/lookup', { method: 'POST', json: request });
}

export interface WineProfileParams {
  name: string;
  vintage: string;
  appellation?: string;
  producer?: string;
  /** Vin grapeminds choisi parmi les candidats (pas de nouvelle recherche). */
  id?: number;
  /** Langue de l'utilisateur pour les textes (`fr` par défaut côté serveur). */
  lang?: WineProfileLanguage;
}

/**
 * Fiche du vin (grapeminds) d'une bouteille de cave : session requise, chaque
 * consultation coûte du quota grapeminds (cache serveur de 24 h).
 */
export function fetchWineProfile(params: WineProfileParams): Promise<WineProfile> {
  return requestJson<WineProfile>(`/market/wine-profile${queryString(params)}`);
}

/** Administration : import d'un fichier d'observations (gabarit CSV ou JSON). */
export async function importMarketData(request: ImportRequest): Promise<ImportResult> {
  const result = await requestJson<ImportResult>('/market/import', { method: 'POST', json: request });
  notifyDataChanged('market-sync');
  return result;
}

// ─── Annonces des membres (marketplace_listings) ─────────────────────────────

export type ListingStatus = 'brouillon' | 'active' | 'reservee' | 'vendue' | 'retiree';

export type BottleFormat =
  | 'demi-bouteille'
  | 'bouteille'
  | 'magnum'
  | 'double-magnum'
  | 'jeroboam'
  | 'rehoboam'
  | 'mathusalem'
  | 'imperiale';

export interface Listing {
  id: string;
  /** Absent de la vue publique (`GET /listings`) : seulement sur « mes annonces ». */
  sellerId?: string;
  /** Absent de la vue publique : lien vers la cave privée du vendeur. */
  cellarBottleId?: string | null;
  wineVintageId?: string | null;
  title: string;
  vintage: string;
  region: Region;
  wineType: WineTypeCode;
  format: BottleFormat;
  priceEur: number;
  quantity: number;
  description: string;
  images: string[];
  condition?: Record<string, unknown> | null;
  status: ListingStatus;
  soldPriceEur?: number | null;
  soldAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ListListingsParams {
  page?: number;
  pageSize?: number;
  region?: Region;
  wineType?: WineTypeCode;
  vintage?: string;
  format?: BottleFormat;
  priceMin?: number;
  priceMax?: number;
  search?: string;
  status?: ListingStatus;
  sortBy?: 'createdAt' | 'priceEur' | 'vintage';
  sortOrder?: 'asc' | 'desc';
}

export interface CreateListingInput {
  cellarBottleId?: string;
  wineVintageId?: string;
  title: string;
  vintage: string;
  region: Region;
  wineType: WineTypeCode;
  format?: BottleFormat;
  /** Prix unitaire en euros, ≥ 50 €. */
  priceEur: number;
  quantity: number;
  description?: string;
  images?: string[];
  /** `active` publie immédiatement ; `brouillon` par défaut côté base. */
  status?: Extract<ListingStatus, 'brouillon' | 'active'>;
}

/** Transitions vendeur : brouillon → active/retirée, active ⇄ réservée, retirée → brouillon. */
export type UpdateListingInput = Partial<Omit<CreateListingInput, 'status' | 'cellarBottleId'>> & {
  status?: Extract<ListingStatus, 'brouillon' | 'active' | 'reservee' | 'retiree'>;
};

/** Annonces publiques (actives), paginées et filtrées côté serveur. */
export function fetchListings(params: ListListingsParams = {}): Promise<Paginated<Listing>> {
  return requestJson(`/listings${queryString(params)}`);
}

/** Annonces du membre connecté, tous statuts confondus (pages agrégées). */
export async function fetchMyListings(): Promise<Listing[]> {
  const items: Listing[] = [];
  for (let page = 1; page <= 20; page++) {
    // Tolère une réponse non paginée (simple tableau).
    const data = await requestJson<Listing[] | Paginated<Listing>>(`/listings/mine${queryString({ page, pageSize: 100 })}`);
    if (Array.isArray(data)) return data;
    items.push(...data.items);
    if (page >= data.totalPages) break;
  }
  return items;
}

export async function createListing(input: CreateListingInput): Promise<Listing> {
  if (!(input.priceEur >= MIN_PRICE_EUR)) {
    throw new ApiError(400, `Le prix de vente doit être d'au moins ${MIN_PRICE_EUR} €.`);
  }
  const listing = await requestJson<Listing>('/listings', { method: 'POST', json: input });
  notifyDataChanged('listings');
  return listing;
}

export async function updateListing(id: string, input: UpdateListingInput): Promise<Listing> {
  if (input.priceEur !== undefined && !(input.priceEur >= MIN_PRICE_EUR)) {
    throw new ApiError(400, `Le prix de vente doit être d'au moins ${MIN_PRICE_EUR} €.`);
  }
  const listing = await requestJson<Listing>(`/listings/${encodeURIComponent(id)}`, { method: 'PATCH', json: input });
  notifyDataChanged('listings');
  return listing;
}

/** Suppression définitive : seulement pour un brouillon ou une annonce retirée. */
export async function deleteListing(id: string): Promise<void> {
  await requestJson<void>(`/listings/${encodeURIComponent(id)}`, { method: 'DELETE' });
  notifyDataChanged('listings');
}

/** Copie de toutes les données du compte (RGPD, #262). */
export function exportAccountData(): Promise<unknown> {
  return requestJson<unknown>('/account/export', { cache: 'no-store' });
}
