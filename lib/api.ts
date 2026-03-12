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

export async function fetchBottles(): Promise<Bottle[]> {
  const res = await fetch(`${API_BASE}/bottles`);
  if (!res.ok) throw new Error(`Failed to fetch bottles: ${res.status}`);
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
  const json = await res.json();
  // Backend wraps the result in { success, scanResult, ... }
  return json.scanResult ?? json;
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
