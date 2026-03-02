export type PlanTier = 'free' | 'premium' | 'pro';

export interface SubscriptionPlan {
  id: PlanTier;
  name: string;
  price: number;
  yearlyPrice: number;
  features: string[];
  limits: {
    scansPerMonth: number;
    maxBottles: number;
    reportsPerMonth: number;
    marketplace: boolean;
    advancedScore: boolean;
    notaryMode: boolean;
  };
}

export const PLANS: SubscriptionPlan[] = [
  {
    id: 'free',
    name: 'Essentiel',
    price: 0,
    yearlyPrice: 0,
    features: [
      '3 scans par mois',
      'Cave limitee a 20 bouteilles',
      'Score de confiance basique',
      'Estimation indicative',
    ],
    limits: { scansPerMonth: 3, maxBottles: 20, reportsPerMonth: 0, marketplace: false, advancedScore: false, notaryMode: false },
  },
  {
    id: 'premium',
    name: 'Premium',
    price: 29,
    yearlyPrice: 290,
    features: [
      'Scans illimites',
      'Cave illimitee',
      'Score de confiance avance',
      '3 rapports PDF / mois',
      'Historique des prix',
      'Tendances marche',
    ],
    limits: { scansPerMonth: -1, maxBottles: -1, reportsPerMonth: 3, marketplace: false, advancedScore: true, notaryMode: false },
  },
  {
    id: 'pro',
    name: 'Pro Notaire',
    price: 89,
    yearlyPrice: 890,
    features: [
      'Tout Premium inclus',
      'Rapports succession illimites',
      'Mode Notaire',
      'Export CSV + PDF certifie',
      'Multi-caves',
      'Support prioritaire',
    ],
    limits: { scansPerMonth: -1, maxBottles: -1, reportsPerMonth: -1, marketplace: true, advancedScore: true, notaryMode: true },
  },
];
