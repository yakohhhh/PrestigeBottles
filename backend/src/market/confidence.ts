import { lang } from '../common/lang';
import type { Bottle } from '../shared/types';
import { reasonList } from './cote';
import type { CodedReason } from './reason-codes';

export type ConfidenceLevel = 'eleve' | 'moyen' | 'faible';

export interface ConfidenceInput {
  /** Nombre de comparables retenus pour l'estimation. */
  comparablesCount: number;
  /** Nombre de sources distinctes concordantes. */
  sourcesCount: number;
  /** Dispersion relative des prix ((p75 - p25) / médiane), null si inconnu. */
  dispersionRatio: number | null;
  /** Ancienneté médiane des comparables en jours, null si inconnu. */
  medianAgeDays: number | null;
  /** Confiance OCR (0-100) si l'entrée provient d'un scan ; omise si inconnue (0). */
  ocrConfidence?: number;
  /** Score de risque contrefaçon/incohérence (0-100), voir #73. */
  authenticityRiskScore?: number;
  /** L'état/provenance (#71) est-il renseigné ? */
  hasCondition?: boolean;
}

export interface ConfidenceResult {
  /** Score 0-100, reproductible pour une même entrée. */
  score: number;
  level: ConfidenceLevel;
  /** Justification lisible de chaque composante du score. */
  reasons: string[];
  /** Code et paramètres de chaque raison, même ordre que `reasons` (#204). */
  reasonCodes: CodedReason[];
}

/**
 * Score de confiance basé sur la donnée (#70) : fonction pure et déterministe
 * de la quantité/qualité des comparables, de leur concordance, de la
 * fraîcheur, de l'OCR et des signaux d'authenticité.
 */
export function computeConfidence(input: ConfidenceInput): ConfidenceResult {
  const reasons = reasonList(lang());
  let score = 0;

  // 1. Volume de comparables — la composante principale.
  const { comparablesCount } = input;
  if (comparablesCount === 0) {
    score += 10;
    reasons.add('bouteille.comparables', { nombre: comparablesCount, palier: 'aucun' }, 'Aucune vente comparable conclue : données insuffisantes, aucune cote estimée', 'Ninguna venta comparable cerrada: datos insuficientes, sin cotización estimada');
  } else if (comparablesCount < 3) {
    score += 25;
    reasons.add('bouteille.comparables', { nombre: comparablesCount, palier: 'insuffisant' }, `Seulement ${comparablesCount} vente(s) comparable(s) : données insuffisantes, aucune cote estimée`, `Solo ${comparablesCount} venta(s) comparable(s): datos insuficientes, sin cotización estimada`);
  } else if (comparablesCount < 5) {
    score += 40;
    reasons.add('bouteille.comparables', { nombre: comparablesCount, palier: 'minimal' }, `${comparablesCount} comparables retenus`, `${comparablesCount} ventas comparables seleccionadas`);
  } else if (comparablesCount < 8) {
    score += 50;
    reasons.add('bouteille.comparables', { nombre: comparablesCount, palier: 'bon' }, `${comparablesCount} comparables retenus : bon échantillon`, `${comparablesCount} ventas comparables seleccionadas: buena muestra`);
  } else {
    score += 55;
    reasons.add('bouteille.comparables', { nombre: comparablesCount, palier: 'solide' }, `${comparablesCount} comparables retenus : échantillon solide`, `${comparablesCount} ventas comparables seleccionadas: muestra sólida`);
  }

  // 2. Concordance inter-sources.
  if (input.sourcesCount >= 2) {
    const bonus = Math.min(15, (input.sourcesCount - 1) * 5);
    score += bonus;
    reasons.add('bouteille.sources', { nombre: input.sourcesCount }, `${input.sourcesCount} sources indépendantes concordantes`, `${input.sourcesCount} fuentes independientes concordantes`);
  } else if (comparablesCount > 0) {
    reasons.add('bouteille.sources', { nombre: input.sourcesCount }, 'Une seule source de marché : pas de recoupement', 'Una sola fuente de mercado: sin contraste');
  }

  // 3. Fraîcheur des données.
  if (input.medianAgeDays !== null) {
    if (input.medianAgeDays <= 60) {
      score += 10;
      reasons.add('bouteille.fraicheur', { palier: 'moins-2-mois', ageMedianJours: input.medianAgeDays }, 'Comparables récents (moins de 2 mois)', 'Ventas comparables recientes (menos de 2 meses)');
    } else if (input.medianAgeDays <= 180) {
      score += 6;
      reasons.add('bouteille.fraicheur', { palier: 'moins-6-mois', ageMedianJours: input.medianAgeDays }, 'Comparables de moins de 6 mois', 'Ventas comparables de menos de 6 meses');
    } else if (input.medianAgeDays <= 365) {
      score += 3;
      reasons.add('bouteille.fraicheur', { palier: 'moins-1-an', ageMedianJours: input.medianAgeDays }, 'Comparables de moins d\'un an', 'Ventas comparables de menos de un año');
    } else {
      reasons.add('bouteille.fraicheur', { palier: 'plus-1-an', ageMedianJours: input.medianAgeDays }, 'Comparables anciens (plus d\'un an)', 'Ventas comparables antiguas (más de un año)');
    }
  }

  // 4. Dispersion des prix.
  if (input.dispersionRatio !== null) {
    if (input.dispersionRatio <= 0.05) {
      score += 12;
      reasons.add('bouteille.dispersion', { palier: 'tres-homogene', ratio: input.dispersionRatio }, 'Prix très homogènes entre les ventes', 'Precios muy homogéneos entre las ventas');
    } else if (input.dispersionRatio <= 0.15) {
      score += 8;
      reasons.add('bouteille.dispersion', { palier: 'homogene', ratio: input.dispersionRatio }, 'Prix homogènes entre les ventes', 'Precios homogéneos entre las ventas');
    } else if (input.dispersionRatio <= 0.3) {
      score += 4;
      reasons.add('bouteille.dispersion', { palier: 'moderee', ratio: input.dispersionRatio }, 'Dispersion de prix modérée', 'Dispersión de precios moderada');
    } else {
      score -= 5;
      reasons.add('bouteille.dispersion', { palier: 'dispersee', ratio: input.dispersionRatio }, 'Prix très dispersés entre les ventes : fourchette élargie', 'Precios muy dispersos entre las ventas: horquilla ampliada');
    }
  }

  // 5. Qualité de la lecture OCR le cas échéant.
  if (input.ocrConfidence !== undefined && input.ocrConfidence > 0) {
    const bonus = Math.round((Math.max(0, Math.min(100, input.ocrConfidence)) / 100) * 8);
    score += bonus;
    reasons.add('bouteille.lecture-etiquette', { confianceOcr: Math.round(input.ocrConfidence) }, `Lecture d'étiquette : confiance OCR ${Math.round(input.ocrConfidence)}%`, `Lectura de etiqueta: confianza OCR ${Math.round(input.ocrConfidence)}%`);
  }

  // 6. État/provenance renseignés (#71).
  if (input.hasCondition) {
    score += 5;
    reasons.add('bouteille.etat-renseigne', {}, 'État et provenance renseignés', 'Estado y procedencia indicados');
  } else {
    reasons.add('bouteille.etat-non-renseigne', {}, 'État/provenance non renseignés', 'Estado/procedencia sin indicar');
  }

  // 7. Signaux d'incohérence (#73).
  if (input.authenticityRiskScore !== undefined && input.authenticityRiskScore > 0) {
    const penalty = Math.round(input.authenticityRiskScore * 0.5);
    score -= penalty;
    reasons.add('bouteille.incoherences', { penalite: penalty }, `Signaux d'incohérence détectés : -${penalty} points`, `Señales de incoherencia detectadas: -${penalty} puntos`);
  }

  const finalScore = Math.max(0, Math.min(100, Math.round(score)));
  const level: ConfidenceLevel = finalScore >= 70 ? 'eleve' : finalScore >= 45 ? 'moyen' : 'faible';

  return { score: finalScore, level, reasons: reasons.texts, reasonCodes: reasons.codes };
}

/**
 * Confiance de lecture d'étiquette d'une bouteille (#266) : seulement si elle
 * vient d'un scan (trace `scanEngine` ou `scanCorrected`). Une saisie manuelle
 * ou importée n'a pas de lecture OCR : pas de « confiance OCR » affichée.
 */
export function scanOcrConfidence(bottle: Pick<Bottle, 'confiance' | 'scanEngine' | 'scanCorrected'>): number | undefined {
  const scanned = !!bottle.scanEngine || typeof bottle.scanCorrected === 'boolean';
  return scanned && bottle.confiance > 0 ? bottle.confiance : undefined;
}
