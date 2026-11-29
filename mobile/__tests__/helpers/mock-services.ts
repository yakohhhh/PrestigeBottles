/**
 * Doubles du câblage de l'application (`src/services.ts`) pour les tests
 * d'écrans : chaque méthode de l'API est un jest.fn, la session est réelle
 * (stockage en mémoire).
 */
import { useStore } from 'zustand';
import { createSessionStore, type SessionState } from '../../src/session/store';
import { memorySessionStorage } from '../../src/session/memory-storage';
import type { ApiClient } from '../../src/api/client';

type Mocked<T> = { [K in keyof T]: T[K] extends (...args: infer A) => infer R ? jest.Mock<R, A> : T[K] };

const methods = [
  'login', 'register', 'refresh', 'me', 'updateProfile', 'changePassword',
  'listBottlesPage', 'listBottles', 'getBottle', 'createBottle', 'updateBottle', 'deleteBottle', 'cellarStats',
  'scanLabel', 'scanQuote', 'bottleInsight', 'valuationHistory', 'recommendations', 'portfolioAnalytics', 'alerts',
  'reports', 'report', 'createReport', 'marketOverview', 'marketWines', 'marketWine',
] as const;

export const mockApi = Object.fromEntries(methods.map((name) => [name, jest.fn()])) as unknown as Mocked<ApiClient>;

export const sessionStore = createSessionStore({ api: () => mockApi, storage: memorySessionStorage() });

export function resetMockApi() {
  for (const name of methods) (mockApi[name] as jest.Mock).mockReset();
}

export const servicesModule = {
  API_BASE: 'http://192.168.1.20:3000/backend-api',
  api: mockApi,
  sessionStore,
  useSession: <T,>(selector: (state: SessionState) => T) => useStore(sessionStore, selector),
};

export function navigationMock() {
  return { navigate: jest.fn(), goBack: jest.fn() };
}
