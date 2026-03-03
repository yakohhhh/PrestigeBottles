import { ScanData, QualityTier } from '../models/Bottle';
import { APPELLATIONS, KNOWN_DOMAINS, DOMAIN_KEYWORDS, QUALITY_KEYWORDS } from '../data/wine-database';

const SAMPLE_LABELS: string[] = [
  `CHATEAU MARGAUX\nPREMIER GRAND CRU CLASSE\nMARGAUX\nAppellation Margaux Controlee\n2015\nMis en bouteille au Chateau`,
  `PETRUS\nPOMEROL\nGrand Vin\n2010\nAppellation Pomerol Controlee`,
  `DOMAINE DE LA ROMANEE-CONTI\nROMANEE-CONTI\nAppellation Romanee-Conti Controlee\nGrand Cru\n2018\nMis en bouteille au Domaine`,
  `DOM PERIGNON\nVintage 2012\nChampagne\nBrut\nElabore par Moet et Chandon`,
  `CHATEAU LAFITE ROTHSCHILD\nPAUILLAC\nPremier Grand Cru Classe\n2016\nAppellation Pauillac Controlee`,
  `KRUG\nGrande Cuvee\nChampagne\n170eme Edition\nReims France`,
  `CHATEAU LYNCH-BAGES\nGrand Cru Classe\nPauillac\n2019\nAppellation Pauillac Controlee\nMis en bouteille au Chateau`,
  `GUIGAL\nCOTE-ROTIE\nLA MOULINE\n2017\nAppellation Cote-Rotie Controlee`,
  `CHATEAU D'YQUEM\nSAUTERNES\nPremier Cru Superieur Classe\n2009\nAppellation Sauternes Controlee`,
  `LOUIS ROEDERER\nCRISTAL\n2014\nChampagne\nBrut Millesime`,
  `CHATEAU PALMER\nMARGAUX\nTroisieme Grand Cru Classe\n2018\nAppellation Margaux Controlee`,
  `DOMAINE ARMAND ROUSSEAU\nGEVREY-CHAMBERTIN\nCLOS SAINT-JACQUES\nPremier Cru\n2019`,
  `CHATEAU CHEVAL BLANC\nSAINT-EMILION GRAND CRU\nPremier Grand Cru Classe A\n2015`,
  `BOLLINGER\nLA GRANDE ANNEE\n2014\nChampagne Brut`,
  `CHATEAU HAUT-BRION\nPESSAC-LEOGNAN\nPremier Grand Cru Classe\n2016\nGraves`,
];

function delay(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function detectVintage(text: string): number | null {
  const match = text.match(/\b(19[5-9]\d|20[0-2]\d)\b/);
  return match ? parseInt(match[1], 10) : null;
}

function detectDomain(text: string): string {
  const normalized = text.toLowerCase();
  for (const domainName of Object.keys(KNOWN_DOMAINS)) {
    if (normalized.includes(domainName.toLowerCase())) {
      return domainName;
    }
  }
  for (const keyword of DOMAIN_KEYWORDS) {
    const regex = new RegExp(`(${keyword}[\\s\\w'-]+)`, 'i');
    const match = text.match(regex);
    if (match) {
      return match[1].trim().replace(/\n/g, ' ').substring(0, 40);
    }
  }
  const lines = text.split('\n').filter(l => l.trim().length > 0);
  return lines[0]?.trim() || 'Domaine Inconnu';
}

function detectAppellation(text: string): string {
  const normalized = text.toLowerCase();
  const sorted = Object.keys(APPELLATIONS).sort((a, b) => b.length - a.length);
  for (const appName of sorted) {
    if (normalized.includes(appName.toLowerCase())) {
      return appName;
    }
  }
  return 'Inconnu';
}

function detectQuality(text: string): QualityTier {
  const normalized = text.toLowerCase();
  const sorted = Object.keys(QUALITY_KEYWORDS).sort((a, b) => b.length - a.length);
  for (const keyword of sorted) {
    if (normalized.includes(keyword.toLowerCase())) {
      return QUALITY_KEYWORDS[keyword];
    }
  }
  return 'Inconnu';
}

function calculateOcrConfidence(domain: string, vintage: number | null, appellation: string, quality: QualityTier): number {
  let score = 20;
  if (domain !== 'Domaine Inconnu') score += 25;
  if (Object.keys(KNOWN_DOMAINS).some(d => d.toLowerCase() === domain.toLowerCase())) score += 10;
  if (vintage !== null) score += 20;
  if (appellation !== 'Inconnu') score += 15;
  if (quality !== 'Inconnu') score += 10;
  return Math.min(score, 98);
}

export async function analyzeWineLabel(rawText: string): Promise<ScanData> {
  const processingTime = 1500 + Math.random() * 1500;
  await delay(processingTime);

  const domain = detectDomain(rawText);
  const vintage = detectVintage(rawText);
  const appellation = detectAppellation(rawText);
  const quality = detectQuality(rawText);
  const confidence = calculateOcrConfidence(domain, vintage, appellation, quality);

  return {
    rawText,
    confidence,
    detectedDomain: domain,
    detectedVintage: vintage,
    detectedAppellation: appellation,
    detectedQuality: quality,
    scannedAt: new Date().toISOString(),
  };
}

export function simulateCameraCapture(): string {
  const idx = Math.floor(Math.random() * SAMPLE_LABELS.length);
  return SAMPLE_LABELS[idx];
}
