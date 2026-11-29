/**
 * Stockage de la session : trousseau chiffré du téléphone (expo-secure-store,
 * Keychain iOS / Keystore Android). Sur le web (aperçu Expo), SecureStore
 * n'existe pas : AsyncStorage (localStorage) sert de repli.
 */
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { SessionUser } from '../api/types';

export interface StoredSession {
  accessToken: string;
  refreshToken?: string;
  expiresAt?: number;
  user: SessionUser;
}

export interface SessionStorage {
  load(): Promise<StoredSession | null>;
  save(session: StoredSession): Promise<void>;
  clear(): Promise<void>;
}

// Jeton et métadonnées séparés : SecureStore limite chaque valeur à ~2 Ko sur Android.
const ACCESS_KEY = 'pb.session.access';
const META_KEY = 'pb.session.meta';

interface KeyValue {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
}

const secureBackend: KeyValue = {
  get: (key) => SecureStore.getItemAsync(key),
  set: (key, value) => SecureStore.setItemAsync(key, value),
  remove: (key) => SecureStore.deleteItemAsync(key),
};

const asyncBackend: KeyValue = {
  get: (key) => AsyncStorage.getItem(key),
  set: (key, value) => AsyncStorage.setItem(key, value),
  remove: (key) => AsyncStorage.removeItem(key),
};

function isSessionUser(value: unknown): value is SessionUser {
  if (!value || typeof value !== 'object') return false;
  const user = value as Record<string, unknown>;
  return typeof user.id === 'string' && typeof user.email === 'string' && (user.role === 'user' || user.role === 'admin');
}

export function createSessionStorage(backend: KeyValue): SessionStorage {
  return {
    async load() {
      try {
        const [accessToken, meta] = await Promise.all([backend.get(ACCESS_KEY), backend.get(META_KEY)]);
        if (!accessToken || !meta) return null;
        const parsed = JSON.parse(meta) as Partial<StoredSession>;
        if (!isSessionUser(parsed.user)) return null;
        return {
          accessToken,
          user: { ...parsed.user, name: typeof parsed.user.name === 'string' ? parsed.user.name : '' },
          ...(typeof parsed.refreshToken === 'string' ? { refreshToken: parsed.refreshToken } : {}),
          ...(typeof parsed.expiresAt === 'number' ? { expiresAt: parsed.expiresAt } : {}),
        };
      } catch {
        return null;
      }
    },
    async save({ accessToken, ...meta }) {
      await backend.set(ACCESS_KEY, accessToken);
      await backend.set(META_KEY, JSON.stringify(meta));
    },
    async clear() {
      await Promise.all([backend.remove(ACCESS_KEY).catch(() => undefined), backend.remove(META_KEY).catch(() => undefined)]);
    },
  };
}

export const deviceSessionStorage: SessionStorage = createSessionStorage(Platform.OS === 'web' ? asyncBackend : secureBackend);
