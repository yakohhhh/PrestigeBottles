/**
 * Câblage de l'application : un client API et une session partagés.
 * Les écrans importent `api` et `useSession` d'ici.
 */
import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { useStore } from 'zustand';
import { createApiClient } from './api/client';
import { resolveApiBase } from './config/api';
import { createSessionStore, type SessionState } from './session/store';
import { deviceSessionStorage } from './session/storage';

export const API_BASE = resolveApiBase({
  configured: process.env.EXPO_PUBLIC_API_BASE_URL,
  hostUri: Constants.expoConfig?.hostUri ?? null,
  // Sur Android, « localhost » désigne le téléphone (ou l'émulateur) lui-même.
  androidEmulator: Platform.OS === 'android',
});

export const sessionStore = createSessionStore({
  api: () => api,
  storage: deviceSessionStorage,
});

export const api = createApiClient({
  baseUrl: API_BASE,
  auth: {
    getAccessToken: () => sessionStore.getState().accessToken,
    refresh: () => sessionStore.getState().refreshSession(),
    onUnauthorized: () => sessionStore.getState().expire(),
  },
});

export function useSession<T>(selector: (state: SessionState) => T): T {
  return useStore(sessionStore, selector);
}
