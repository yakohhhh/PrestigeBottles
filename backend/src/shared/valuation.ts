import { ScanData, ValuationResult, MarketTrend } from './types';
import {
  APPELLATIONS,
  EXCEPTIONAL_VINTAGES,
  WEAK_VINTAGES,
  KNOWN_DOMAINS,
} from './wine-database';

// NOTE (#69) : ce module est le barème HEURISTIQUE de repli. Le chemin de
// valorisation principal passe par MarketValuationService (médiane de ventes
// comparables réelles). Toute composante pseudo-aléatoire (seededRandom) a été
// supprimée : une même étiquette donne toujours la même estimation.

export function getQualityMultiplier(quality: string): number {
  switch (quality) {
    case 'Grand Cru Classe': return 3.5;
    case 'Grand Cru': return 2.5;
    case 'Premier Cru': return 2.0;
    case '1er Cru': return 1.8;
    case 'Village': return 1.2;
    default: return 1.0;
  }
}

export function getVintageMultiplier(vintage: number | null): number {
  if (!vintage) return 1.0;
  if (EXCEPTIONAL_VINTAGES[vintage]) return EXCEPTIONAL_VINTAGES[vintage];
  if (WEAK_VINTAGES.includes(vintage)) return 0.6;
  const age = new Date().getFullYear() - vintage;
  if (age > 30) return 1.8;
  if (age > 20) return 1.4;
  if (age > 10) return 1.2;
  return 1.0;
}

function determineTrend(vintage: number | null, quality: string): MarketTrend {
  if (!vintage) return 'stable';
  const age = new Date().getFullYear() - vintage;
  if (quality === 'Grand Cru Classe' || quality === 'Grand Cru') {
    if (age >= 5 && age <= 15) return 'up';
    if (age > 30) return 'stable';
  }
  if (EXCEPTIONAL_VINTAGES[vintage]) return 'up';
  if (WEAK_VINTAGES.includes(vintage)) return 'down';
  if (age < 3) return 'stable';
  return 'stable';
}

function calculateLiquidity(region: string, vintage: number | null, quality: string): number {
  let base = 50;
  const regionBonus: Record<string, number> = {
    'Bordeaux': 20, 'Bourgogne': 18, 'Champagne': 22, 'Rhone': 12,
    'Loire': 8, 'Alsace': 6, 'Provence': 10, 'Languedoc': 5,
  };
  base += regionBonus[region] || 0;
  if (quality === 'Grand Cru Classe' || quality === 'Grand Cru') base += 10;
  if (quality === 'Premier Cru') base += 5;
  if (vintage && EXCEPTIONAL_VINTAGES[vintage]) base += 10;
  return Math.max(15, Math.min(98, base));
}

export function estimateValue(scanData: ScanData): ValuationResult {
  const { detectedDomain, detectedVintage, detectedAppellation, detectedQuality, confidence: ocrConf } = scanData;

  let basePrice: number;
  const knownDomain = Object.entries(KNOWN_DOMAINS).find(
    ([name]) => name.toLowerCase() === detectedDomain.toLowerCase(),
  );

  if (knownDomain) {
    basePrice = knownDomain[1].base;
  } else if (APPELLATIONS[detectedAppellation]) {
    basePrice = APPELLATIONS[detectedAppellation].base;
  } else {
    // Vin non référencé : base fixe documentée (pas de bruit aléatoire).
    basePrice = 25;
  }

  const vintageMultiplier = getVintageMultiplier(detectedVintage);
  const qualityMultiplier = getQualityMultiplier(detectedQuality);

  const estimatedMid = Math.round(basePrice * vintageMultiplier * qualityMultiplier);
  const estimatedLow = Math.round(estimatedMid * 0.82);
  const estimatedHigh = Math.round(estimatedMid * 1.18);

  const appellationData = APPELLATIONS[detectedAppellation];
  const region = knownDomain ? knownDomain[1].region : (appellationData?.region || 'Autre');

  const liquidityScore = calculateLiquidity(region, detectedVintage, detectedQuality);
  const marketTrend = determineTrend(detectedVintage, detectedQuality);

  const valuationConfidence = Math.round(
    ocrConf * 0.5 +
    (knownDomain ? 30 : appellationData ? 20 : 5) +
    (detectedVintage ? 15 : 0),
  );

  return {
    estimatedLow,
    estimatedHigh,
    estimatedMid,
    liquidityScore,
    marketTrend,
    confidence: Math.min(valuationConfidence, 97),
  };
}

export function trendToPercent(trend: MarketTrend, vintage: number | null): number {
  // Pourcentage indicatif déterministe, fonction de la tendance et de l'âge.
  const age = vintage ? Math.max(0, new Date().getFullYear() - vintage) : 0;
  if (trend === 'up') return parseFloat((5 + Math.min(age, 20) * 0.4).toFixed(1));
  if (trend === 'down') return parseFloat((-2 - Math.min(age, 10) * 0.3).toFixed(1));
  return 1.5;
}
