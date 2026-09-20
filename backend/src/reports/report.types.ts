import { ConfidenceLevel } from '../market/confidence';

export type ReportStatus = 'auto' | 'en-attente-expert' | 'certifie-expert' | 'rejete-expert';

export interface ReportLine {
  bottleId: string;
  nom: string;
  millesime: string;
  region: string;
  quantite: number;
  /** Valorisation marché unitaire (mid), null si suspendue (#73). */
  valeurUnitaireMarche: number | null;
  basis: string;
  confidenceLevel: ConfidenceLevel;
  authenticityVerdict: string;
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
   * Empreinte SHA-256 du contenu certifié (lignes + total + expert + date) :
   * toute altération ultérieure du rapport invalide la preuve.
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
