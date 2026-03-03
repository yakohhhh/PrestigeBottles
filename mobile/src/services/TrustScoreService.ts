import { ScanData } from '../models/Bottle';
import { ValuationResult } from './ValuationService';
import { APPELLATIONS, EXCEPTIONAL_VINTAGES, WEAK_VINTAGES, KNOWN_DOMAINS } from '../data/wine-database';

export interface TrustScoreResult {
  totalScore: number;
  rarityScore: number;
  vintageScore: number;
  coherenceScore: number;
  marketScore: number;
}

export interface ScoreLabel {
  label: string;
  color: string;
}

export interface ScoreBreakdownItem {
  label: string;
  score: number;
  maxScore: number;
  description: string;
}

function seededRandom(seed: string): number {
  let h = 0;
  for (let i = 0; i < seed.length; i++) {
    h = ((h << 5) - h + seed.charCodeAt(i)) | 0;
  }
  return ((h & 0x7fffffff) % 1000) / 1000;
}

export function calculateTrustScore(scanData: ScanData, valuation: ValuationResult): TrustScoreResult {
  const { detectedDomain, detectedVintage, detectedAppellation, detectedQuality, confidence: ocrConf } = scanData;
  const seed = `${detectedDomain}-${detectedVintage}`;

  // Rarity score (0-25)
  let rarityScore = 8;
  const appData = APPELLATIONS[detectedAppellation];
  if (appData) {
    rarityScore = appData.tier === 3 ? 20 : appData.tier === 2 ? 14 : 8;
  }
  const isKnown = Object.keys(KNOWN_DOMAINS).some(d => d.toLowerCase() === detectedDomain.toLowerCase());
  if (isKnown) rarityScore = Math.min(25, rarityScore + 5);
  rarityScore = Math.min(25, Math.round(rarityScore + seededRandom(seed + 'rar') * 3));

  // Vintage score (0-25)
  let vintageScore = 12;
  if (detectedVintage) {
    if (EXCEPTIONAL_VINTAGES[detectedVintage]) {
      vintageScore = 22 + Math.round(seededRandom(seed + 'vin') * 3);
    } else if (WEAK_VINTAGES.includes(detectedVintage)) {
      vintageScore = 5 + Math.round(seededRandom(seed + 'vin') * 3);
    } else {
      const age = new Date().getFullYear() - detectedVintage;
      vintageScore = age > 10 ? 16 : 13;
      vintageScore += Math.round(seededRandom(seed + 'vin') * 3);
    }
  }
  vintageScore = Math.min(25, vintageScore);

  // Coherence score (0-25) based on OCR confidence and data completeness
  let coherenceScore = Math.round(ocrConf * 0.2);
  if (detectedDomain !== 'Domaine Inconnu') coherenceScore += 3;
  if (detectedVintage) coherenceScore += 3;
  if (detectedAppellation !== 'Inconnu') coherenceScore += 3;
  if (detectedQuality !== 'Inconnu') coherenceScore += 2;
  coherenceScore = Math.min(25, coherenceScore);

  // Market score (0-25) simulated
  let marketScore = 15 + Math.round(seededRandom(seed + 'mkt') * 10);
  if (valuation.marketTrend === 'up') marketScore = Math.min(25, marketScore + 3);
  if (valuation.marketTrend === 'down') marketScore = Math.max(5, marketScore - 5);
  marketScore = Math.min(25, marketScore);

  const totalScore = Math.min(100, rarityScore + vintageScore + coherenceScore + marketScore);

  return { totalScore, rarityScore, vintageScore, coherenceScore, marketScore };
}

export function getScoreLabel(score: number): ScoreLabel {
  if (score >= 90) return { label: 'Excellent', color: '#22C55E' };
  if (score >= 70) return { label: 'Bon', color: '#B8963E' };
  if (score >= 50) return { label: 'Moyen', color: '#F59E0B' };
  return { label: 'Faible', color: '#EF4444' };
}

export function getScoreBreakdown(result: TrustScoreResult): ScoreBreakdownItem[] {
  return [
    { label: 'Rarete', score: result.rarityScore, maxScore: 25, description: 'Rarete du domaine et de l\'appellation sur le marche secondaire.' },
    { label: 'Millesime', score: result.vintageScore, maxScore: 25, description: 'Qualite et reputation du millesime selon les critiques.' },
    { label: 'Coherence', score: result.coherenceScore, maxScore: 25, description: 'Fiabilite des donnees extraites et correspondances trouvees.' },
    { label: 'Indice Marche', score: result.marketScore, maxScore: 25, description: 'Dynamique actuelle du marche pour cette categorie.' },
  ];
}
