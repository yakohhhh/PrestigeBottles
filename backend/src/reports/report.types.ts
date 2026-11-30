import { ConfidenceLevel } from '../market/confidence';
import type { MarketMatchStatus } from '../market/match-status';

export type ReportStatus = 'auto' | 'en-attente-expert' | 'certifie-expert' | 'rejete-expert';

export interface ReportLine {
  bottleId: string;
  nom: string;
  millesime: string;
  region: string;
  quantite: number;
  /** Cote de marché unitaire (mid), null si données insuffisantes ou suspendue (#73). */
  valeurUnitaireMarche: number | null;
  /** `ventes-comparables`, `donnees-insuffisantes` ou `rapprochement-a-confirmer` (#254). */
  basis: string;
  confidenceLevel: ConfidenceLevel;
  authenticityVerdict: string;
  /** État du rapprochement avec le référentiel (absent : aucun vin rapproché). */
  matchStatus?: MarketMatchStatus;
}

/** Contre-signature d'un expert accrédité (#78). */
export interface ExpertReview {
  expertId: string;
  expertName: string;
  expertEmail: string;
  accreditation: string;
  decision: 'certifie' | 'rejete';
  comment?: string;
  signedAt: string;
  /**
   * Sceau serveur HMAC-SHA-256 du rapport et de tous les champs de revue :
   * toute altération invalide le sceau. Ce n'est pas une signature légale
   * ni une vérification indépendante de l'accréditation déclarée.
   */
  signatureHash: string;
}

export interface ValuationReport {
  id: string;
  createdAt: string;
  requestedById: string;
  requestedByEmail: string;
  lines: ReportLine[];
  totalMarketValue: number;
  /** Seuil au-delà duquel la revue expert est exigée (EUR). */
  expertThreshold: number;
  status: ReportStatus;
  review?: ExpertReview;
}
