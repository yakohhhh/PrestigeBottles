import { ApiError, NetworkError } from '../src/api/errors';
import type { AuthResult } from '../src/api/types';
import { SESSION_EXPIRED_NOTICE, createSessionStore, isExpired, type SessionApi } from '../src/session/store';
import { createSessionStorage } from '../src/session/storage';
import { memorySessionStorage } from '../src/session/memory-storage';

const user = { id: 'u1', email: 'membre@exemple.fr', name: 'Membre', role: 'user' as const };
const NOW = 1_900_000_000_000;

function makeApi(overrides: Partial<SessionApi> = {}): jest.Mocked<SessionApi> {
  return {
    login: jest.fn(async (): Promise<AuthResult> => ({ accessToken: 'access-1', refreshToken: 'refresh-1', expiresAt: NOW / 1000 + 3600, user })),
    register: jest.fn(async (): Promise<AuthResult> => ({ accessToken: null, user: null, requiresEmailConfirmation: true })),
    refresh: jest.fn(async (): Promise<AuthResult> => ({ accessToken: 'access-2', refreshToken: 'refresh-2', expiresAt: NOW / 1000 + 7200, user })),
    me: jest.fn(async () => user),
    ...overrides,
  } as jest.Mocked<SessionApi>;
}

function makeStore(api: SessionApi, storage = memorySessionStorage()) {
  return { store: createSessionStore({ api: () => api, storage, now: () => NOW }), storage };
}

describe('session', () => {
  it('connecte, mémorise le jeton dans le stockage et le relit au démarrage', async () => {
    const api = makeApi();
    const { store, storage } = makeStore(api);
    await store.getState().signIn('membre@exemple.fr', 'Password123!');
    expect(store.getState()).toMatchObject({ status: 'signedIn', accessToken: 'access-1', refreshToken: 'refresh-1', user });
    expect(storage.current).toEqual({ accessToken: 'access-1', refreshToken: 'refresh-1', expiresAt: NOW / 1000 + 3600, user });

    const second = makeStore(api, storage).store;
    await second.getState().restore();
    expect(second.getState()).toMatchObject({ status: 'signedIn', accessToken: 'access-1' });
    expect(api.me).toHaveBeenCalled();
  });

  it('sans session enregistrée, affiche la connexion', async () => {
    const { store } = makeStore(makeApi());
    await store.getState().restore();
    expect(store.getState().status).toBe('signedOut');
  });

  it('rafraîchit au démarrage un jeton expiré', async () => {
    const api = makeApi();
    const storage = memorySessionStorage({ accessToken: 'old', refreshToken: 'refresh-old', expiresAt: NOW / 1000 - 10, user });
    const { store } = makeStore(api, storage);
    await store.getState().restore();
    expect(api.refresh).toHaveBeenCalledWith('refresh-old');
    expect(store.getState().accessToken).toBe('access-2');
    expect(storage.current?.refreshToken).toBe('refresh-2');
  });

  it('un seul rafraîchissement pour plusieurs requêtes simultanées', async () => {
    const api = makeApi();
    const { store } = makeStore(api, memorySessionStorage({ accessToken: 'old', refreshToken: 'r', user }));
    await store.getState().restore();
    const [a, b] = await Promise.all([store.getState().refreshSession(), store.getState().refreshSession()]);
    expect(a).toBe('access-2');
    expect(b).toBe('access-2');
    expect(api.refresh).toHaveBeenCalledTimes(1);
  });

  it('jeton de rafraîchissement refusé : déconnexion avec un message', async () => {
    const api = makeApi({ refresh: jest.fn(async () => { throw new ApiError(401, 'Session expirée : reconnectez-vous'); }) });
    const { store, storage } = makeStore(api, memorySessionStorage({ accessToken: 'old', refreshToken: 'r', user }));
    await store.getState().restore();
    await expect(store.getState().refreshSession()).resolves.toBeNull();
    expect(store.getState()).toMatchObject({ status: 'signedOut', notice: SESSION_EXPIRED_NOTICE, accessToken: null });
    expect(storage.current).toBeNull();
  });

  it('hors ligne : la session est gardée', async () => {
    const api = makeApi({
      me: jest.fn(async () => { throw new NetworkError('http://x'); }),
      refresh: jest.fn(async () => { throw new NetworkError('http://x'); }),
    });
    const { store } = makeStore(api, memorySessionStorage({ accessToken: 'old', refreshToken: 'r', user }));
    await store.getState().restore();
    expect(store.getState().status).toBe('signedIn');
    await expect(store.getState().refreshSession()).resolves.toBeNull();
    expect(store.getState().status).toBe('signedIn');
  });

  it('jeton local (sans rafraîchissement) refusé au démarrage : reconnexion', async () => {
    const api = makeApi({ me: jest.fn(async () => { throw new ApiError(401, 'Token invalide ou expiré'); }) });
    const { store } = makeStore(api, memorySessionStorage({ accessToken: 'jwt-local', user }));
    await store.getState().restore();
    expect(store.getState()).toMatchObject({ status: 'signedOut', notice: SESSION_EXPIRED_NOTICE });
    expect(api.refresh).not.toHaveBeenCalled();
  });

  it("inscription avec confirmation par e-mail : pas de session tant que le lien n'est pas ouvert", async () => {
    const { store } = makeStore(makeApi());
    await store.getState().restore();
    await expect(
      store.getState().signUp({ email: 'n@exemple.fr', password: 'Password123!', name: 'N', adultDeclaration: true }),
    ).resolves.toEqual({ requiresEmailConfirmation: true });
    expect(store.getState().status).toBe('signedOut');
  });

  it('inscription sans confirmation (mode local) : connecté directement', async () => {
    const api = makeApi({ register: jest.fn(async () => ({ accessToken: 'jwt', user })) });
    const { store } = makeStore(api);
    await expect(store.getState().signUp({ email: 'n@exemple.fr', password: 'Password123!', name: 'N', adultDeclaration: true })).resolves.toEqual({
      requiresEmailConfirmation: false,
    });
    expect(store.getState()).toMatchObject({ status: 'signedIn', accessToken: 'jwt' });
  });

  it('identifiants refusés : erreur remontée, aucune session', async () => {
    const api = makeApi({ login: jest.fn(async () => { throw new ApiError(401, 'Email ou mot de passe incorrect'); }) });
    const { store } = makeStore(api);
    await expect(store.getState().signIn('a@b.fr', 'x')).rejects.toThrow('Email ou mot de passe incorrect');
    expect(store.getState().status).not.toBe('signedIn');
  });

  it('déconnexion : jeton effacé du stockage', async () => {
    const { store, storage } = makeStore(makeApi());
    await store.getState().signIn('a@b.fr', 'x');
    await store.getState().signOut();
    expect(store.getState()).toMatchObject({ status: 'signedOut', user: null, accessToken: null, notice: null });
    expect(storage.current).toBeNull();
  });

  it('met à jour le profil en gardant le jeton de rafraîchissement', async () => {
    const { store, storage } = makeStore(makeApi());
    await store.getState().signIn('a@b.fr', 'x');
    await store.getState().setUser({ ...user, name: 'Nouveau nom' }, 'access-3');
    expect(store.getState()).toMatchObject({ accessToken: 'access-3', refreshToken: 'refresh-1' });
    expect(storage.current?.user.name).toBe('Nouveau nom');
  });

  it('expiration avec une marge de 60 s', () => {
    expect(isExpired(undefined, NOW)).toBe(false);
    expect(isExpired(NOW / 1000 + 30, NOW)).toBe(true);
    expect(isExpired(NOW / 1000 + 120, NOW)).toBe(false);
  });
});

describe('stockage de la session', () => {
  function backend() {
    const map = new Map<string, string>();
    return {
      map,
      get: async (k: string) => map.get(k) ?? null,
      set: async (k: string, v: string) => void map.set(k, v),
      remove: async (k: string) => void map.delete(k),
    };
  }

  it('sépare le jeton des métadonnées et relit la session', async () => {
    const kv = backend();
    const storage = createSessionStorage(kv);
    await storage.save({ accessToken: 'a'.repeat(1500), refreshToken: 'r', expiresAt: 10, user });
    expect(kv.map.get('pb.session.access')).toHaveLength(1500);
    expect(JSON.parse(kv.map.get('pb.session.meta')!)).toEqual({ refreshToken: 'r', expiresAt: 10, user });
    await expect(storage.load()).resolves.toEqual({ accessToken: 'a'.repeat(1500), refreshToken: 'r', expiresAt: 10, user });
    await storage.clear();
    expect(kv.map.size).toBe(0);
  });

  it('ignore une session corrompue ou incomplète', async () => {
    const kv = backend();
    const storage = createSessionStorage(kv);
    kv.map.set('pb.session.access', 'a');
    kv.map.set('pb.session.meta', '{pas du json');
    await expect(storage.load()).resolves.toBeNull();
    kv.map.set('pb.session.meta', JSON.stringify({ user: { id: 1 } }));
    await expect(storage.load()).resolves.toBeNull();
    kv.map.set('pb.session.meta', JSON.stringify({ user: { ...user, role: 'superadmin' } }));
    await expect(storage.load()).resolves.toBeNull();
  });
});
