export interface Bottle {
  id: string;
  name: string;
  appellation: string;
  region: Region;
  vintage: number;
  quantity: number;
  unitValue: number;
  previousValue: number;
  confidenceScore: number;
  liquidityScore: number;
  trend12m: number;
  status: BottleStatus;
  image?: string;
  notes?: string;
  acquisitionDate?: string;
  acquisitionPrice?: number;
}

// Source unique des régions, partagée avec le site et le backend (#197).
import type { Region } from '../../../backend/src/shared/regions';

export type { Region };

export type BottleStatus = 'en_cave' | 'en_vente' | 'vendue' | 'en_attente';

export interface MarketplaceItem {
  id: string;
  bottleId: string;
  name: string;
  appellation: string;
  region: Region;
  vintage: number;
  suggestedPrice: number;
  listingPrice?: number;
  commission: number;
  status: MarketplaceStatus;
  daysListed?: number;
}

export type MarketplaceStatus = 'disponible' | 'en_vente' | 'vendue' | 'en_attente';

export interface PortfolioSummary {
  totalValue: number;
  previousTotalValue: number;
  confidenceScore: number;
  liquidityScore: number;
  bottleCount: number;
  regionDistribution: { region: Region; value: number; percentage: number }[];
  valuationHistory: { date: string; value: number }[];
}

export interface UserProfile {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  userType: UserType;
  plan: PlanType;
  avatar?: string;
  company?: string;
  siret?: string;
}

export type UserType = 'particulier' | 'gestionnaire';
export type PlanType = 'decouverte' | 'patrimoine' | 'expert';

export interface MarketIndex {
  region: string;
  value: number;
  change: number;
  trend: 'up' | 'down' | 'stable';
}
