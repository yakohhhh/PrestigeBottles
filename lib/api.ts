/**
 * API client for the NestJS backend.
 */

import { getApiBase } from './api-base';

const API_BASE = getApiBase();

export type Region = 'Bordeaux' | 'Bourgogne' | 'Champagne' | 'Rhone' | 'Loire' | 'Alsace' | 'Languedoc' | 'Provence' | 'Autre';
export type MarketTrend = 'up' | 'down' | 'stable';

export interface Bottle {
  id: string;
  nom: string;
  appellation: string;
  region: Region;
  millesime: string;
  quantite: number;
  valeurUnitaire: number;
  confiance: number;
  liquidite: number;
  tendance12m: number;
  addedAt: string;
  color?: string;
}

export interface ScanData {
  rawText: string;
  confidence: number;
  detectedDomain: string;
  detectedVintage: number | null;
  detectedAppellation: string;
  detectedRegion: Region;
  detectedQuality: string;
  scannedAt: string;
}

export interface ValuationResult {
  estimatedLow: number;
  estimatedHigh: number;
  estimatedMid: number;
  liquidityScore: number;
  marketTrend: MarketTrend;
  confidence: number;
}

export interface ScanResult {
  scanData: ScanData;
  valuation: ValuationResult;
}

export interface ScanAndAddResult {
  bottle: Bottle;
  scanResult: ScanResult;
}

export interface CellarStats {
  totalBottles: number;
  totalReferences: number;
  totalValue: number;
  averageConfidence: number;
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
  const suffix = query.size > 0 ? `?${query.toString()}` : '';
  const res = await fetch(`${API_BASE}/bottles${suffix}`);
  if (!res.ok) throw new Error(`Failed to fetch bottles: ${res.status}`);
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
  if (!res.ok) throw new Error(`Failed to fetch bottle: ${res.status}`);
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
  if (!res.ok) throw new Error(`Failed to update bottle: ${res.status}`);
  return res.json();
}

export async function fetchCellarStats(): Promise<CellarStats> {
  const res = await fetch(`${API_BASE}/bottles/stats`);
  if (!res.ok) throw new Error(`Failed to fetch stats: ${res.status}`);
  return res.json();
}

export async function deleteBottle(id: string): Promise<void> {
  const res = await fetch(`${API_BASE}/bottles/${id}`, { method: 'DELETE' });
  if (!res.ok) throw new Error(`Failed to delete bottle: ${res.status}`);
}

export async function createBottle(data: Omit<Bottle, 'id' | 'addedAt'>): Promise<Bottle> {
  const res = await fetch(`${API_BASE}/bottles`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!res.ok) throw new Error(`Failed to create bottle: ${res.status}`);
  return res.json();
}

// ─── Insights (valorisation marché, confiance, authenticité, reco) ───────────

export type RecommendationAction = 'boire' | 'garder' | 'vendre';

export interface RecommendationItem {
  bottleId: string;
  nom: string;
  millesime: string;
  region: string;
  quantite: number;
  valeurUnitaire: number;
  action: RecommendationAction;
  horizon: 'ce-trimestre' | '12-mois' | 'long-terme';
  reasons: string[];
  drinkWindow?: DrinkWindow;
  marketplacePath?: string;
}

export interface DrinkWindow {
  from: number;
  to: number;
  status: 'en-garde' | 'apogee' | 'a-boire' | 'depassee';
  position: number;
  label: string;
}

export interface CellarRecommendations {
  asOf: string;
  summary: Record<RecommendationAction, number> & { produitVenteEstime: number };
  items: RecommendationItem[];
}

export interface BottleInsight {
  bottle: Bottle;
  valuation: {
    basis: 'ventes-comparables' | 'repli-heuristique';
    status: 'valide' | 'suspendue';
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
    fallbackReason?: string;
  };
  confidence: { score: number; level: 'eleve' | 'moyen' | 'faible'; reasons: string[] };
  authenticity: {
    verdict: 'ok' | 'a-verifier' | 'suspect';
    riskScore: number;
    flags: { code: string; severity: string; message: string }[];
  };
  recommendation: {
    action: RecommendationAction;
    horizon: 'ce-trimestre' | '12-mois' | 'long-terme';
    reasons: string[];
    drinkWindow?: DrinkWindow;
    marketplacePath?: string;
  };
}

export async function fetchBottleInsight(id: string): Promise<BottleInsight> {
  const res = await fetch(`${API_BASE}/insights/bottles/${id}`);
  if (!res.ok) throw new Error(`Failed to fetch insight: ${res.status}`);
  return res.json();
}

export async function fetchRecommendations(): Promise<CellarRecommendations> {
  const res = await fetch(`${API_BASE}/insights/recommendations`);
  if (!res.ok) throw new Error(`Failed to fetch recommendations: ${res.status}`);
  return res.json();
}

// ─── OCR / Scan ───────────────────────────────────────────────────────────────

/**
 * Scan a wine label image and get back OCR + valuation data.
 * Returns the scan result WITHOUT saving the bottle.
 */
export async function scanLabel(imageFile: File): Promise<ScanResult> {
  const form = new FormData();
  form.append('image', imageFile);
  const res = await fetch(`${API_BASE}/ocr/scan`, { method: 'POST', body: form });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`OCR failed (${res.status}): ${text}`);
  }
  return res.json();
}

/**
 * Scan a wine label and immediately add the bottle to the cellar.
 */
export async function scanAndAdd(imageFile: File, quantite = 1): Promise<ScanAndAddResult> {
  const form = new FormData();
  form.append('image', imageFile);
  form.append('quantite', String(quantite));
  const res = await fetch(`${API_BASE}/scan-and-add`, { method: 'POST', body: form });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Scan-and-add failed (${res.status}): ${text}`);
  }
  return res.json();
}
