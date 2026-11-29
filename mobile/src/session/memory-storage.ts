// Sans dépendance native : utilisable sous Node (tests de bout en bout).
import type { SessionStorage, StoredSession } from './storage';

/** Stockage en mémoire (tests). */
export function memorySessionStorage(initial: StoredSession | null = null): SessionStorage & { current: StoredSession | null } {
  const storage = {
    current: initial,
    async load() {
      return storage.current;
    },
    async save(session: StoredSession) {
      storage.current = session;
    },
    async clear() {
      storage.current = null;
    },
  };
  return storage;
}
