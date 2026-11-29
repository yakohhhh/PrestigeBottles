/**
 * État d'interface partagé entre écrans (filtres de la cave, mode simplifié).
 * Les données (cave, cotes, analyses) viennent de l'API, jamais d'ici.
 */
import { create } from 'zustand';
import { DEFAULT_FILTER, type CellarFilter } from '../features/portfolio';

interface UiState {
  cellarFilter: CellarFilter;
  setCellarFilter: (update: Partial<CellarFilter>) => void;
  resetCellarFilter: () => void;
  isSimplified: boolean;
  setSimplified: (value: boolean) => void;
}

export const useAppStore = create<UiState>((set) => ({
  cellarFilter: DEFAULT_FILTER,
  setCellarFilter: (update) =>
    set((state) => ({
      cellarFilter: {
        ...state.cellarFilter,
        ...update,
        // Changer de pays réinitialise la région (filtre « pays, puis région », #197).
        ...(update.country !== undefined && update.region === undefined ? { region: 'all' as const } : {}),
      },
    })),
  resetCellarFilter: () => set({ cellarFilter: DEFAULT_FILTER }),
  isSimplified: false,
  setSimplified: (value) => set({ isSimplified: value }),
}));
