export type Region = 'Bordeaux' | 'Bourgogne' | 'Champagne' | 'Rhone' | 'Loire' | 'Alsace' | 'Languedoc' | 'Provence' | 'Autre';
export type WineColor = 'Rouge' | 'Blanc' | 'Rose' | 'Effervescent';
export type MarketTrend = 'up' | 'down' | 'stable';
export type QualityTier = 'Grand Cru Classe' | 'Grand Cru' | 'Premier Cru' | '1er Cru' | 'Village' | 'Regional' | 'Inconnu';

export interface Bottle {
  id: string;
  domain: string;
  appellation: string;
  region: Region;
  vintage: number;
  color: WineColor;
  qualityTier: QualityTier;
  quantity: number;
  estimatedLow: number;
  estimatedHigh: number;
  estimatedMid: number;
  trustScore: number;
  liquidityScore: number;
  marketTrend: MarketTrend;
  addedAt: string;
  scanData?: ScanData;
}

export interface ScanData {
  rawText: string;
  confidence: number;
  detectedDomain: string;
  detectedVintage: number | null;
  detectedAppellation: string;
  detectedQuality: QualityTier;
  scannedAt: string;
}

export interface BottleSummary {
  totalBottles: number;
  totalValue: number;
  avgTrustScore: number;
  avgLiquidityScore: number;
  regionBreakdown: { region: Region; count: number; value: number; percentage: number }[];
}
