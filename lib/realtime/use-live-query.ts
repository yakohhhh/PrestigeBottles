'use client';

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { ApiError } from '@/lib/api';
import { subscribeDataChanges } from './invalidation';
import type { InvalidationTopic, RealtimeStatus, TableChange, TableSubscription } from './types';
import { useRealtimeTables } from './use-realtime-table';

export interface LiveQueryOptions<T> {
  /** Identifie la requête (paramètres sérialisés) : un changement de clé recharge. */
  key: string;
  fetcher: () => Promise<T>;
  /** Tables publiques dont un changement déclenche un rechargement. */
  tables?: readonly TableSubscription[];
  /** Invalidations locales / inter-onglets qui déclenchent un rechargement. */
  topics?: readonly InvalidationTopic[];
  /** Intervalle d'actualisation quand le temps réel n'est pas disponible (ms). */
  pollMs?: number;
  /** Regroupe les rafales de changements Realtime en un seul rechargement (ms). */
  debounceMs?: number;
  /** Recharge au retour sur l'onglet / la fenêtre (défaut : oui). */
  refetchOnFocus?: boolean;
  /** Désactive la requête (identifiant manquant, etc.). */
  enabled?: boolean;
  /** Filtre les changements Realtime pertinents (défaut : tous). */
  shouldRefetch?: (change: TableChange) => boolean;
  /**
   * Données privées : jamais diffusées en direct au navigateur (#142).
   * L'actualisation périodique continue même si des tables publiques liées
   * sont suivies, et le statut ne dépasse pas `polling`.
   */
  privateData?: boolean;
}

export interface LiveQueryResult<T> {
  /** Dernières données reçues (éventuellement celles d'une clé précédente pendant le rechargement). */
  data: T | null;
  error: Error | null;
  /** Vrai tant que les données de la clé courante ne sont pas arrivées. */
  loading: boolean;
  status: RealtimeStatus;
  /** Horodatage (ms) de la dernière réponse réussie. */
  updatedAt: number | null;
  refresh: () => Promise<void>;
  /** Remplace localement les données (mise à jour optimiste). */
  mutate: (updater: (current: T | null) => T | null) => void;
}

const DEFAULT_POLL_MS = 60_000;
const DEFAULT_DEBOUNCE_MS = 800;
/** Pas de rechargement au focus si la dernière réponse a moins de 5 s. */
const FOCUS_THROTTLE_MS = 5_000;

function subscribeOnline(callback: () => void) {
  window.addEventListener('online', callback);
  window.addEventListener('offline', callback);
  return () => {
    window.removeEventListener('online', callback);
    window.removeEventListener('offline', callback);
  };
}

/** `navigator.onLine`, faux uniquement quand le navigateur se sait hors ligne. */
export function useOnline(): boolean {
  return useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine,
    () => true,
  );
}

function isVisible() {
  return typeof document === 'undefined' || document.visibilityState !== 'hidden';
}

interface State<T> {
  key: string | null;
  data: T | null;
  error: Error | null;
  updatedAt: number | null;
}

/**
 * Données « vivantes » : chargement initial via l'API, puis
 * - rechargement (débouncé) à chaque changement Realtime des tables publiques ;
 * - actualisation périodique quand Realtime n'est pas confirmé (repli) ;
 * - rechargement au retour sur l'onglet et sur invalidation (mutation locale
 *   ou dans un autre onglet).
 * Les réponses arrivées dans le désordre sont ignorées.
 */
export function useLiveQuery<T>({
  key,
  fetcher,
  tables = [],
  topics = [],
  pollMs = DEFAULT_POLL_MS,
  debounceMs = DEFAULT_DEBOUNCE_MS,
  refetchOnFocus = true,
  enabled = true,
  shouldRefetch,
  privateData = false,
}: LiveQueryOptions<T>): LiveQueryResult<T> {
  const [state, setState] = useState<State<T>>({ key: null, data: null, error: null, updatedAt: null });

  const fetcherRef = useRef(fetcher);
  const shouldRefetchRef = useRef(shouldRefetch);
  useEffect(() => {
    fetcherRef.current = fetcher;
    shouldRefetchRef.current = shouldRefetch;
  });

  const sequence = useRef(0);
  const lastFetchAt = useRef(0);
  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const run = useCallback(async () => {
    const id = ++sequence.current;
    lastFetchAt.current = Date.now();
    try {
      const data = await fetcherRef.current();
      if (id !== sequence.current) return;
      setState({ key, data, error: null, updatedAt: Date.now() });
    } catch (cause) {
      if (id !== sequence.current) return;
      const error = cause instanceof Error ? cause : new Error(String(cause));
      // On garde les dernières données valides de la même clé : une coupure
      // passagère n'efface pas l'écran.
      setState((previous) => ({
        key,
        data: previous.key === key ? previous.data : null,
        error,
        updatedAt: previous.key === key ? previous.updatedAt : null,
      }));
    }
  }, [key]);

  const scheduleRefetch = useCallback(() => {
    if (debounceTimer.current) clearTimeout(debounceTimer.current);
    debounceTimer.current = setTimeout(() => {
      debounceTimer.current = null;
      void run();
    }, debounceMs);
  }, [run, debounceMs]);

  useEffect(
    () => () => {
      if (debounceTimer.current) clearTimeout(debounceTimer.current);
    },
    [],
  );

  // Chargement initial et à chaque changement de paramètres.
  useEffect(() => {
    if (!enabled) return;
    void run();
  }, [run, enabled]);

  // Temps réel (tables publiques).
  const realtime = useRealtimeTables(
    tables,
    (change) => {
      if (shouldRefetchRef.current && !shouldRefetchRef.current(change)) return;
      scheduleRefetch();
    },
    enabled && tables.length > 0,
  );
  const live = !privateData && tables.length > 0 && realtime === 'live';

  // Invalidations locales et inter-onglets.
  const topicsKey = topics.join('|');
  useEffect(() => {
    if (!enabled || !topicsKey) return;
    const unsubscribers = topicsKey
      .split('|')
      .map((topic) => subscribeDataChanges(topic as InvalidationTopic, scheduleRefetch));
    return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
  }, [enabled, topicsKey, scheduleRefetch]);

  // Repli : actualisation périodique tant que l'onglet est visible.
  useEffect(() => {
    if (!enabled || live || pollMs <= 0) return;
    const timer = setInterval(() => {
      if (isVisible()) void run();
    }, pollMs);
    return () => clearInterval(timer);
  }, [enabled, live, pollMs, run]);

  // Retour sur l'onglet : les changements manqués pendant l'absence sont rattrapés.
  useEffect(() => {
    if (!enabled || !refetchOnFocus) return;
    const onFocus = () => {
      if (!isVisible() || Date.now() - lastFetchAt.current < FOCUS_THROTTLE_MS) return;
      void run();
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onFocus);
    return () => {
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onFocus);
    };
  }, [enabled, refetchOnFocus, run]);

  const online = useOnline();
  // Échec réseau (pas une réponse HTTP) : backend ou connexion injoignable.
  const unreachable = state.key === key && state.error !== null && !(state.error instanceof ApiError);
  const status: RealtimeStatus = !online || unreachable ? 'offline' : live ? 'live' : 'polling';

  const mutate = useCallback(
    (updater: (current: T | null) => T | null) =>
      setState((previous) => ({ ...previous, data: updater(previous.data) })),
    [],
  );

  return {
    data: state.data,
    error: state.key === key ? state.error : null,
    loading: enabled && state.key !== key,
    status,
    updatedAt: state.updatedAt,
    refresh: run,
    mutate,
  };
}
