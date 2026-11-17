import { create } from 'zustand';
import { Bottle, PortfolioSummary, UserProfile, MarketplaceItem, MarketIndex, NotaireClient, Region } from '../types';
import { regionCountry, type RegionCountry } from '../../../backend/src/shared/regions';
import { mockBottles, mockPortfolio, mockUser, mockMarketplaceItems, mockMarketIndices, mockNotaireClients } from '../data/mock';

interface AppState {
  // User
  user: UserProfile;
  updateUser: (updates: Partial<UserProfile>) => void;

  // Portfolio
  portfolio: PortfolioSummary;

  // Bottles
  bottles: Bottle[];
  /** Filtre « pays, puis région » (#197) ; null = « Autres régions » (région `Autre`). */
  selectedCountryFilter: RegionCountry | null | 'all';
  selectedRegionFilter: Region | 'all';
  searchQuery: string;
  setCountryFilter: (country: RegionCountry | null | 'all') => void;
  setRegionFilter: (region: Region | 'all') => void;
  setSearchQuery: (query: string) => void;
  getFilteredBottles: () => Bottle[];

  // Marketplace
  marketplaceItems: MarketplaceItem[];

  // Market
  marketIndices: MarketIndex[];

  // Notaire (B2B)
  notaireClients: NotaireClient[];
  isNotaireMode: boolean;
  setNotaireMode: (value: boolean) => void;

  // Simplified mode
  isSimplified: boolean;
  setSimplified: (value: boolean) => void;
}

export const useAppStore = create<AppState>((set, get) => ({
  // User
  user: mockUser,
  updateUser: (updates) =>
    set((state) => ({ user: { ...state.user, ...updates } })),

  // Portfolio
  portfolio: mockPortfolio,

  // Bottles
  bottles: mockBottles,
  selectedCountryFilter: 'all',
  selectedRegionFilter: 'all',
  searchQuery: '',
  setCountryFilter: (country) => set({ selectedCountryFilter: country, selectedRegionFilter: 'all' }),
  setRegionFilter: (region) => set({ selectedRegionFilter: region }),
  setSearchQuery: (query) => set({ searchQuery: query }),
  getFilteredBottles: () => {
    const { bottles, selectedCountryFilter, selectedRegionFilter, searchQuery } = get();
    let filtered = bottles;

    if (selectedCountryFilter !== 'all') {
      filtered = filtered.filter((b) => regionCountry(b.region) === selectedCountryFilter);
    }
    if (selectedRegionFilter !== 'all') {
      filtered = filtered.filter((b) => b.region === selectedRegionFilter);
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      filtered = filtered.filter(
        (b) =>
          b.name.toLowerCase().includes(q) ||
          b.appellation.toLowerCase().includes(q) ||
          b.region.toLowerCase().includes(q)
      );
    }

    return filtered;
  },

  // Marketplace
  marketplaceItems: mockMarketplaceItems,

  // Market
  marketIndices: mockMarketIndices,

  // Notaire
  notaireClients: mockNotaireClients,
  isNotaireMode: false,
  setNotaireMode: (value) => set({ isNotaireMode: value }),

  // Simplified mode
  isSimplified: false,
  setSimplified: (value) => set({ isSimplified: value }),
}));
