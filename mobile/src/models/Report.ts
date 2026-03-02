export type ReportType = 'succession' | 'assurance' | 'patrimoine' | 'investissement';
export type ReportStatus = 'genere' | 'certifie' | 'en_cours' | 'expire';

export interface Report {
  id: string;
  type: ReportType;
  reference: string;
  createdAt: string;
  recipient?: string;
  totalValue: number;
  bottleCount: number;
  avgTrustScore: number;
  status: ReportStatus;
}

export interface ReportConfig {
  type: ReportType;
  label: string;
  description: string;
  features: string[];
  requiresPremium: boolean;
}

export const REPORT_CONFIGS: ReportConfig[] = [
  {
    type: 'succession',
    label: 'Rapport Succession',
    description: 'Valorisation patrimoniale pour transmission et succession notariale.',
    features: ['Valorisation certifiable', 'Detail par bouteille', 'Mention legale', 'Score de confiance'],
    requiresPremium: false,
  },
  {
    type: 'assurance',
    label: 'Rapport Assurance',
    description: 'Estimation pour declaration de valeur aupres de votre assureur.',
    features: ['Valeur de remplacement', 'Historique estimations', 'Justificatifs marche'],
    requiresPremium: true,
  },
  {
    type: 'patrimoine',
    label: 'Rapport Patrimoine',
    description: 'Vue consolidee de votre cave comme actif financier.',
    features: ['Analyse portefeuille', 'Distribution regionale', 'Performance temporelle', 'Recommandations'],
    requiresPremium: true,
  },
  {
    type: 'investissement',
    label: 'Rapport Investissement',
    description: 'Analyse du potentiel de plus-value de votre cave.',
    features: ['Tendances marche', 'Potentiel appreciation', 'Liquidite par lot', 'Benchmarks'],
    requiresPremium: true,
  },
];
