import type { ScanResult, ScanValuation } from '../../src/api/types';

export const quotedValuation: ScanValuation = {
  basis: 'ventes-comparables',
  currency: 'EUR',
  estimatedLow: 420,
  estimatedMid: 485,
  estimatedHigh: 540,
  comparablesCount: 7,
  sources: ['Christie’s', 'iDealwine'],
  asOf: '2026-11-20T00:00:00.000Z',
  format: 'bouteille',
  formatFactor: 1,
  decision: 'confirmee',
};

export const insufficientValuation: ScanValuation = {
  basis: 'donnees-insuffisantes',
  currency: 'EUR',
  estimatedLow: null,
  estimatedMid: null,
  estimatedHigh: null,
  comparablesCount: 1,
  sources: [],
  asOf: '2026-11-20T00:00:00.000Z',
  insufficientReason: 'Une seule vente conclue connue pour ce millésime.',
};

/** Cuvée confirmée par le scan, millésime lu : la cote arrive avec le scan. */
export function confirmedScan(overrides: Partial<ScanResult['scanData']> = {}): ScanResult {
  return {
    scanData: {
      rawText: 'CHATEAU MARGAUX 2015 PREMIER GRAND CRU CLASSE',
      decision: { outcome: 'confirmer', reason: 'Nom et millésime lus, cuvée unique du référentiel.', code: 'exacte', thresholdsVersion: '2026-11' },
      wineId: 'chateau-margaux',
      producer: 'Château Margaux',
      candidates: [],
      confidence: 92,
      detectedDomain: 'Château Margaux',
      detectedVintage: 2015,
      detectedAppellation: 'Margaux',
      detectedRegion: 'Bordeaux',
      detectedQuality: 'Premier Grand Cru Classé',
      scannedAt: '2026-11-29T10:00:00.000Z',
      barcode: '3500610033407',
      identifiedBy: 'etiquette',
      engine: 'tesseract',
      format: { format: 'bouteille', volumeMl: 750, source: 'etiquette' },
      ...overrides,
    },
    valuation: quotedValuation,
  };
}

/** Plusieurs cuvées possibles : la cote n'est demandée qu'après le choix. */
export function ambiguousScan(): ScanResult {
  return {
    scanData: {
      rawText: 'BODEGAS VEGA SICILIA RIBERA DEL DUERO',
      decision: { outcome: 'corriger', reason: 'Producteur reconnu, plusieurs cuvées possibles.', code: 'producteur', thresholdsVersion: '2026-11' },
      wineId: null,
      producer: 'Vega Sicilia',
      candidates: [
        { wineId: 'vega-sicilia-unico', name: 'Vega Sicilia Único', producer: 'Vega Sicilia', appellation: 'Ribera del Duero', region: 'RiberaDelDuero', country: 'ES', match: 'producteur' },
        { wineId: 'vega-sicilia-valbuena-5', name: 'Valbuena 5º', producer: 'Vega Sicilia', appellation: 'Ribera del Duero', region: 'RiberaDelDuero', country: 'ES', match: 'producteur' },
      ],
      confidence: 61,
      detectedDomain: 'Vega Sicilia',
      detectedVintage: null,
      detectedAppellation: 'Ribera del Duero',
      detectedRegion: 'Autre',
      detectedQuality: 'Inconnu',
      scannedAt: '2026-11-29T10:00:00.000Z',
      identifiedBy: 'etiquette',
      engine: 'tesseract',
      agingMention: 'Reserva',
      originLevel: 'DO',
      vintageRequired: true,
      format: null,
    },
    valuation: { ...insufficientValuation, pending: true, comparablesCount: 0, insufficientReason: 'Choisissez la cuvée pour obtenir la cote.' },
  };
}

/** Rien de reconnu : la fiche est à saisir. */
export function abstainScan(): ScanResult {
  return {
    scanData: {
      rawText: '',
      decision: { outcome: "s'abstenir", reason: "Texte illisible : aucune cuvée du référentiel n'est proposée.", code: 'illisible', thresholdsVersion: '2026-11' },
      wineId: null,
      candidates: [],
      confidence: 0,
      detectedDomain: 'Domaine Inconnu',
      detectedVintage: null,
      detectedAppellation: 'Inconnu',
      detectedRegion: 'Autre',
      detectedQuality: 'Inconnu',
      scannedAt: '2026-11-29T10:00:00.000Z',
      engine: null,
    },
    valuation: { ...insufficientValuation, comparablesCount: 0, insufficientReason: 'Bouteille non identifiée.' },
  };
}
