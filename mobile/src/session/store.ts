/**
 * Session de l'application : connexion, inscription, rafraîchissement du
 * jeton Supabase (1 h) et déconnexion. Le jeton n'est jamais affiché ni
 * journalisé ; il vit dans le trousseau du téléphone (voir `storage.ts`).
 */
import { createStore, type StoreApi } from 'zustand/vanilla';
import { ApiError, NetworkError } from '../api/errors';
import type { AuthResult, RegisterInput, SessionUser } from '../api/types';
import type { SessionStorage, StoredSession } from './storage';

export type SessionStatus = 'restoring' | 'signedOut' | 'signedIn';

export interface SessionState {
  status: SessionStatus;
  user: SessionUser | null;
  accessToken: string | null;
  refreshToken: string | null;
  expiresAt: number | null;
  /** Message affiché à l'écran de connexion (session expirée…). */
  notice: string | null;
  restore(): Promise<void>;
  signIn(email: string, password: string): Promise<void>;
  /** Renvoie vrai si un e-mail de confirmation doit être ouvert avant la connexion. */
  signUp(input: RegisterInput): Promise<{ requiresEmailConfirmation: boolean }>;
  signOut(notice?: string | null): Promise<void>;
  /** Rafraîchit le jeton (une seule requête à la fois) ; null si impossible. */
  refreshSession(): Promise<string | null>;
  /** Session refusée par le serveur. */
  expire(): void;
  setUser(user: SessionUser, accessToken?: string | null): Promise<void>;
  clearNotice(): void;
}

/** Sous-ensemble du client API utilisé par la session (injecté : testable). */
export interface SessionApi {
  login(email: string, password: string): Promise<AuthResult>;
  register(input: RegisterInput): Promise<AuthResult>;
  refresh(refreshToken: string): Promise<AuthResult>;
  me(): Promise<SessionUser>;
}

export const SESSION_EXPIRED_NOTICE = 'Votre session a expiré : reconnectez-vous.';
/** Marge avant l'expiration à partir de laquelle le jeton est renouvelé (s). */
const REFRESH_MARGIN_S = 60;

export function isExpired(expiresAt: number | null | undefined, nowMs = Date.now()): boolean {
  return typeof expiresAt === 'number' && expiresAt - REFRESH_MARGIN_S <= nowMs / 1000;
}

function toStored(result: AuthResult): StoredSession | null {
  if (!result.accessToken || !result.user) return null;
  return {
    accessToken: result.accessToken,
    user: result.user,
    ...(result.refreshToken ? { refreshToken: result.refreshToken } : {}),
    ...(typeof result.expiresAt === 'number' ? { expiresAt: result.expiresAt } : {}),
  };
}

export function createSessionStore(deps: { api: () => SessionApi; storage: SessionStorage; now?: () => number }): StoreApi<SessionState> {
  const now = deps.now ?? Date.now;
  let refreshing: Promise<string | null> | null = null;

  return createStore<SessionState>((set, get) => {
    const apply = async (stored: StoredSession) => {
      await deps.storage.save(stored);
      set({
        status: 'signedIn',
        user: stored.user,
        accessToken: stored.accessToken,
        refreshToken: stored.refreshToken ?? null,
        expiresAt: stored.expiresAt ?? null,
        notice: null,
      });
    };

    const clear = async (notice: string | null) => {
      await deps.storage.clear();
      set({ status: 'signedOut', user: null, accessToken: null, refreshToken: null, expiresAt: null, notice });
    };

    return {
      status: 'restoring',
      user: null,
      accessToken: null,
      refreshToken: null,
      expiresAt: null,
      notice: null,

      async restore() {
        const stored = await deps.storage.load();
        if (!stored) {
          set({ status: 'signedOut' });
          return;
        }
        set({
          status: 'signedIn',
          user: stored.user,
          accessToken: stored.accessToken,
          refreshToken: stored.refreshToken ?? null,
          expiresAt: stored.expiresAt ?? null,
        });
        if (isExpired(stored.expiresAt, now())) {
          const token = await get().refreshSession();
          if (!token) return;
        }
        // Vérifie la session auprès du serveur ; hors ligne, la session est gardée.
        try {
          const user = await deps.api().me();
          await get().setUser(user);
        } catch (error) {
          if (error instanceof ApiError && error.status === 401) {
            if (get().status === 'signedIn') await clear(SESSION_EXPIRED_NOTICE);
          }
        }
      },

      async signIn(email, password) {
        const result = await deps.api().login(email, password);
        const stored = toStored(result);
        if (!stored) throw new ApiError(500, 'Connexion impossible : réponse du serveur incomplète.');
        await apply(stored);
      },

      async signUp(input) {
        const result = await deps.api().register(input);
        const stored = toStored(result);
        if (stored) {
          await apply(stored);
          return { requiresEmailConfirmation: false };
        }
        return { requiresEmailConfirmation: result.requiresEmailConfirmation ?? true };
      },

      async signOut(notice = null) {
        refreshing = null;
        await clear(notice);
      },

      refreshSession() {
        if (refreshing) return refreshing;
        const { refreshToken } = get();
        if (!refreshToken) {
          // JWT local (7 jours) : pas de rafraîchissement, reconnexion.
          return clear(SESSION_EXPIRED_NOTICE).then(() => null);
        }
        refreshing = (async () => {
          try {
            const stored = toStored(await deps.api().refresh(refreshToken));
            if (!stored) throw new ApiError(401, SESSION_EXPIRED_NOTICE);
            await apply(stored);
            return stored.accessToken;
          } catch (error) {
            // Hors ligne : la session n'est pas perdue, seule la requête échoue.
            if (error instanceof NetworkError) return null;
            await clear(SESSION_EXPIRED_NOTICE);
            return null;
          } finally {
            refreshing = null;
          }
        })();
        return refreshing;
      },

      expire() {
        if (get().status === 'signedIn') void clear(SESSION_EXPIRED_NOTICE);
      },

      async setUser(user, accessToken) {
        const state = get();
        const token = accessToken ?? state.accessToken;
        if (!token) return;
        await apply({
          accessToken: token,
          user,
          ...(state.refreshToken ? { refreshToken: state.refreshToken } : {}),
          ...(state.expiresAt ? { expiresAt: state.expiresAt } : {}),
        });
      },

      clearNotice() {
        set({ notice: null });
      },
    };
  });
}
