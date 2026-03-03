export interface MarketIndex {
  label: string;
  region: string;
  value: number;
  unit: string;
  change: number;
  trend: 'up' | 'down' | 'stable';
  period: string;
}

export interface AuctionResult {
  date: string;
  house: string;
  wine: string;
  vintage: number;
  price: number;
  variance: number;
  positive: boolean;
}

export interface MarketMovement {
  title: string;
  time: string;
  type: 'hausse' | 'baisse' | 'record' | 'vente' | 'alerte';
}

export interface Listing {
  id: string;
  bottleId: string;
  bottleName: string;
  appellation: string;
  askingPrice: number;
  suggestedPrice: number;
  commission: number;
  status: 'disponible' | 'en_vente' | 'vendue' | 'en_attente';
  listedAt: string;
  trustScore: number;
}
