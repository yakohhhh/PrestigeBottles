export const REGIONS = [
  'Bordeaux',
  'Bourgogne',
  'Champagne',
  'Rhone',
  'Loire',
  'Alsace',
  'Languedoc',
  'Provence',
  'Autre',
] as const;
export type Region = (typeof REGIONS)[number];

export const WINE_COLORS = ['Rouge', 'Blanc', 'Rose', 'Effervescent'] as const;
export type WineColor = (typeof WINE_COLORS)[number];

export type MarketTrend = 'up' | 'down' | 'stable';
export type QualityTier =
  | 'Grand Cru Classe'
  | 'Grand Cru'
  | 'Premier Cru'
  | '1er Cru'
  | 'Village'
  | 'Regional'
  | 'Inconnu';

export interface ScanData {
  rawText: string;
  confidence: number;
  detectedDomain: string;
  detectedVintage: number | null;
  detectedAppellation: string;
  detectedRegion: Region;
  detectedQuality: QualityTier;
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
  color?: WineColor;
}

export interface CreateBottleInput {
  nom: string;
  appellation: string;
  region: Region;
  millesime: string;
  quantite: number;
  valeurUnitaire: number;
  confiance: number;
  liquidite: number;
  tendance12m: number;
  color?: WineColor;
}
