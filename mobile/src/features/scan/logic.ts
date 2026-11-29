/**
 * Règles du scan d'étiquette, identiques au site (`components/dashboard/ScanBottleDialog.tsx`) :
 * - la proposition du scan est corrigeable avant l'ajout ;
 * - la cote ne vient que des ventes comparables conclues, et n'est demandée
 *   qu'après le choix de la cuvée et la saisie du millésime (#209) ;
 * - la valeur en cave est la valeur déclarée par le propriétaire, jamais la cote ;
 * - les spiritueux sont refusés ; Crianza, Reserva et Gran Reserva exigent un millésime.
 */
import { mentionRequiresVintage } from '../../../../backend/src/shared/types';
import type { BottleInput, ScanCandidate, ScanOutcome, ScanResult, ScanValuation } from '../../api/types';

export interface Draft {
  nom: string;
  appellation: string;
  millesime: string;
}

export const EMPTY_DRAFT: Draft = { nom: '', appellation: '', millesime: '' };

/** Libellé et ton de la décision du scan (#209). */
export const DECISION_DISPLAY: Record<ScanOutcome, { label: string; tone: 'success' | 'warning' | 'danger' }> = {
  confirmer: { label: 'Vin identifié', tone: 'success' },
  corriger: { label: 'À vérifier', tone: 'warning' },
  "s'abstenir": { label: 'Non identifié', tone: 'danger' },
};

/** Valeur déclarée saisie : vide → 0 (non renseignée), sinon montant positif ; null si invalide. */
export function parseDeclaredValue(raw: string): number | null {
  const trimmed = raw.trim().replace(/\s/g, '').replace(',', '.');
  if (trimmed === '') return 0;
  const value = Number(trimmed);
  return Number.isFinite(value) && value >= 0 && value <= 10_000_000 ? Math.round(value * 100) / 100 : null;
}

/** Quantité saisie : entier de 1 à 999 (1 par défaut). */
export function parseQuantity(raw: string): number {
  const value = parseInt(raw, 10);
  if (!Number.isFinite(value) || value < 1) return 1;
  return Math.min(999, value);
}

/** La fiche ajoutée diffère de la proposition du scan (nom, appellation ou millésime). */
export function draftCorrected(initial: Draft, final: Draft): boolean {
  const clean = (value: string) => value.trim().toUpperCase();
  return (
    clean(initial.nom) !== clean(final.nom) ||
    clean(initial.appellation) !== clean(final.appellation) ||
    clean(initial.millesime) !== clean(final.millesime)
  );
}

/** Contenance lue : « 75 cl », « Magnum 1,5 L »… */
export function formatLabel(volumeMl: number): string {
  if (volumeMl === 1500) return 'Magnum 1,5 L';
  if (volumeMl >= 1000) return `${(volumeMl / 1000).toLocaleString('fr-FR')} L`;
  return `${(volumeMl / 10).toLocaleString('fr-FR')} cl`;
}

/** Proposition initiale : rien n'est pré-rempli quand le scan s'abstient. */
export function initialDraftFrom(result: ScanResult): Draft {
  const { scanData } = result;
  const abstain = scanData.decision?.outcome === "s'abstenir";
  return {
    nom: abstain || scanData.detectedDomain === 'Domaine Inconnu' ? '' : scanData.detectedDomain,
    appellation: abstain || scanData.detectedAppellation === 'Inconnu' ? '' : scanData.detectedAppellation,
    millesime: scanData.detectedVintage ? String(scanData.detectedVintage) : '',
  };
}

/** Millésime exigé (Crianza, Reserva, Gran Reserva) : « NV » refusé. */
export function vintageMandatory(result: ScanResult | null): boolean {
  return mentionRequiresVintage(result?.scanData.agingMention);
}

export function millesimePattern(mandatory: boolean): RegExp {
  return mandatory ? /^\d{4}$/ : /^(\d{4}|NV)$/i;
}

export function millesimeValid(value: string, mandatory: boolean): boolean {
  return millesimePattern(mandatory).test(value.trim());
}

/** Fiche complète : nom, millésime valide, valeur déclarée valide, vin (pas spiritueux). */
export function draftComplete(result: ScanResult | null, draft: Draft, declaredValueRaw: string): boolean {
  return (
    draft.nom.trim().length > 0 &&
    millesimeValid(draft.millesime, vintageMandatory(result)) &&
    parseDeclaredValue(declaredValueRaw) !== null &&
    !result?.scanData.outOfScope
  );
}

/** Clé d'une cote : vin retenu + millésime valide ; null sinon. */
export function quoteKey(wineId: string | null, millesime: string, mandatory: boolean): string | null {
  return wineId && millesimeValid(millesime, mandatory) ? `${wineId}|${millesime.trim().toUpperCase()}` : null;
}

/** Clé de la cote déjà jointe au scan (cuvée confirmée, millésime lu), ou null. */
export function scanQuoteKey(result: ScanResult | null): string | null {
  return result?.scanData.wineId && result.scanData.detectedVintage
    ? `${result.scanData.wineId}|${result.scanData.detectedVintage}`
    : null;
}

export interface QuoteState {
  key: string;
  valuation: ScanValuation | null;
  loading: boolean;
  error?: string;
}

/**
 * Cote affichée : celle du scan (cuvée confirmée, millésime lu), sinon celle
 * demandée après le choix ; sinon la raison de son absence.
 */
export function displayedValuation(
  result: ScanResult | null,
  selectedWineId: string | null,
  millesime: string,
  quote: QuoteState | null,
): { valuation: ScanValuation | null; pendingReason: string | null } {
  if (!result) return { valuation: null, pendingReason: null };
  const currentKey = quoteKey(selectedWineId, millesime, vintageMandatory(result));
  const scanApplies =
    !result.valuation.pending &&
    (!result.scanData.wineId ||
      currentKey === `${result.scanData.wineId}|${result.scanData.detectedVintage ?? ''}`);
  const valuation = scanApplies ? result.valuation : quote && quote.key === currentKey ? quote.valuation : null;
  if (valuation) return { valuation, pendingReason: null };
  const pendingReason =
    quote?.key === currentKey && quote?.error
      ? quote.error
      : quote?.key === currentKey && quote?.loading
      ? 'Calcul de la cote…'
      : !selectedWineId
      ? result.valuation.insufficientReason ?? 'Choisissez la cuvée pour obtenir la cote.'
      : 'Saisissez le millésime pour obtenir la cote.';
  return { valuation: null, pendingReason };
}

/** Cote chiffrée (ventes comparables) ou null : jamais d'estimation sans ventes conclues. */
export function quotedRange(valuation: ScanValuation | null): { low: number | null; mid: number; high: number | null } | null {
  if (!valuation || valuation.basis !== 'ventes-comparables' || valuation.estimatedMid === null) return null;
  return { low: valuation.estimatedLow, mid: valuation.estimatedMid, high: valuation.estimatedHigh };
}

/** Explication de la cote affichée sous la fourchette. */
export function valuationExplanation(valuation: ScanValuation): string {
  let text = `Médiane de ${valuation.comparablesCount} ventes comparables conclues`;
  if (valuation.sources.length > 0) text += ` (${valuation.sources.join(', ')})`;
  text += '.';
  if (valuation.formatFactor && valuation.formatFactor !== 1) {
    text += ` Cote du format ${valuation.format} (${valuation.formatFactor.toLocaleString('fr-FR')} × l'équivalent 75 cl).`;
  } else if (valuation.formatAssumed) {
    text += " Cote d'une bouteille de 75 cl (contenance non lue sur l'étiquette).";
  }
  return text;
}

/** Données insuffisantes : pourquoi aucune cote n'est affichée. */
export function insufficientExplanation(valuation: ScanValuation): { title: string; detail: string } {
  const count = valuation.comparablesCount;
  const title =
    'Cote de marché : données insuffisantes' +
    (count === 0 ? ' (aucune vente comparable)' : ` (${count} vente${count > 1 ? 's' : ''} comparable${count > 1 ? 's' : ''}, 3 minimum)`);
  return {
    title,
    detail:
      valuation.insufficientReason ??
      "Aucune estimation n'est affichée sans ventes conclues réelles. La cote apparaîtra dès que des ventes comparables seront connues.",
  };
}

/** Comment la bouteille a été identifiée. */
export function identificationLabel(result: ScanResult): string {
  const { scanData } = result;
  if (scanData.identifiedBy === 'code-barres') {
    return `Identifiée par code-barres ${scanData.barcode} (Open Food Facts${scanData.productName ? ` : ${scanData.productName}` : ''})`;
  }
  if (scanData.barcode) return `Code-barres ${scanData.barcode} inconnu : identification par lecture de l'étiquette`;
  return "Identification par lecture de l'étiquette";
}

/** Consigne de millésime quand il n'a pas été lu. */
export function vintageHint(result: ScanResult): string | null {
  if (result.scanData.detectedVintage) return null;
  return vintageMandatory(result)
    ? `Mention « ${result.scanData.agingMention} » : ce vin est millésimé. Saisissez le millésime de l'étiquette (« NV » impossible).`
    : "Millésime non lu sur l'étiquette : saisissez-le (ou « NV » pour un non millésimé).";
}

/** Fiche envoyée à POST /bottles, exactement comme le site. */
export function buildBottleInput(args: {
  result: ScanResult;
  draft: Draft;
  initialDraft: Draft;
  quantite: number;
  declaredValue: number;
  selectedWineId: string | null;
  selectedCandidate: ScanCandidate | null;
}): BottleInput {
  const { result, draft, initialDraft, quantite, declaredValue, selectedWineId, selectedCandidate } = args;
  const { scanData } = result;
  return {
    nom: draft.nom.trim(),
    appellation: draft.appellation.trim() || draft.nom.trim(),
    region: selectedCandidate?.region ?? scanData.detectedRegion,
    millesime: draft.millesime.trim().toUpperCase(),
    ...(scanData.barcode ? { barcode: scanData.barcode } : {}),
    quantite,
    // Valeur en cave = valeur déclarée (0 si non renseignée) ; la cote est recalculée à part.
    valeurUnitaire: declaredValue,
    // Inconnues au scan : 0 plutôt qu'un score inventé.
    confiance: 0,
    liquidite: 0,
    tendance12m: 0,
    ...(scanData.decision
      ? { scanDecision: scanData.decision.outcome, scanDecisionReason: scanData.decision.reason.slice(0, 500) }
      : {}),
    ...(selectedWineId ? { scanWineId: selectedWineId } : {}),
    ...(scanData.engine ? { scanEngine: scanData.engine } : {}),
    scanCorrected: draftCorrected(initialDraft, draft),
  };
}
