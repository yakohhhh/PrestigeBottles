/**
 * Chargement d'une donnée de l'API : état de chargement, erreur, rechargement
 * (tirer pour actualiser) et invalidation après une écriture (ajout d'une
 * bouteille → la cave, le tableau de bord et les analyses se rechargent).
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { displayMessage } from '../api/errors';

export type DataTopic = 'cellar' | 'reports' | 'profile';

const listeners = new Map<DataTopic, Set<() => void>>();

/** Signale qu'une donnée a changé : les écrans abonnés se rechargent. */
export function invalidate(...topics: DataTopic[]): void {
  for (const topic of topics) listeners.get(topic)?.forEach((listener) => listener());
}

function subscribe(topic: DataTopic, listener: () => void): () => void {
  const set = listeners.get(topic) ?? new Set();
  set.add(listener);
  listeners.set(topic, set);
  return () => {
    set.delete(listener);
  };
}

export interface ApiQuery<T> {
  data: T | undefined;
  error: string | null;
  /** Premier chargement pour ces paramètres (aucun résultat encore). */
  loading: boolean;
  /** Rechargement à la demande (tirer pour actualiser). */
  refreshing: boolean;
  refresh: () => Promise<void>;
}

interface Settled<T> {
  /** Paramètres (clé) du dernier résultat reçu. */
  key: string;
  data: T | undefined;
  error: string | null;
}

export function useApiQuery<T>(
  loader: () => Promise<T>,
  deps: readonly unknown[],
  { topics = [], enabled = true }: { topics?: DataTopic[]; enabled?: boolean } = {},
): ApiQuery<T> {
  const key = JSON.stringify(deps);
  const [settled, setSettled] = useState<Settled<T> | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const generation = useRef(0);
  const mounted = useRef(true);
  const loaderRef = useRef(loader);
  // Dernier chargeur connu, sans relancer la requête à chaque rendu.
  useLayoutEffect(() => {
    loaderRef.current = loader;
  });

  /** Charge pour la clé donnée ; seul le dernier appel l'emporte. */
  const load = useCallback(async (forKey: string) => {
    const current = ++generation.current;
    try {
      const value = await loaderRef.current();
      if (mounted.current && current === generation.current) setSettled({ key: forKey, data: value, error: null });
    } catch (err) {
      // Une erreur garde la dernière donnée connue (affichage hors ligne).
      if (mounted.current && current === generation.current) {
        setSettled((prev) => ({ key: forKey, data: prev?.key === forKey ? prev.data : undefined, error: displayMessage(err) }));
      }
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (enabled) void load(key);
  }, [enabled, key, load]);

  const topicKey = topics.join(',');
  useEffect(() => {
    if (!enabled || !topicKey) return;
    const unsubscribers = (topicKey.split(',') as DataTopic[]).map((topic) => subscribe(topic, () => void load(key)));
    return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
  }, [enabled, topicKey, key, load]);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await load(key);
    } finally {
      if (mounted.current) setRefreshing(false);
    }
  }, [key, load]);

  const fresh = settled?.key === key;
  return {
    data: fresh ? settled.data : undefined,
    error: fresh ? settled.error : null,
    // Requête désactivée (ex. aucun vin rapproché) : jamais « en chargement ».
    loading: enabled && !fresh,
    refreshing,
    refresh,
  };
}
