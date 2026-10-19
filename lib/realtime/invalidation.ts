import type { InvalidationTopic } from './types';

/**
 * Bus d'invalidation des données privées.
 *
 * Le navigateur ne reçoit pas les changements Realtime de la cave (pas de
 * jeton côté client, #142). Après une mutation, on prévient :
 * - les vues de cet onglet (écouteurs en mémoire) ;
 * - les autres onglets du même navigateur (`BroadcastChannel`).
 * Chaque vue abonnée recharge alors ses données depuis l'API.
 */

const CHANNEL_NAME = 'prestige-bottles:sync';

type Listener = () => void;

const listeners = new Map<InvalidationTopic, Set<Listener>>();
let channel: BroadcastChannel | null | undefined;

interface SyncMessage {
  type: 'invalidate';
  topic: InvalidationTopic;
}

function isSyncMessage(value: unknown): value is SyncMessage {
  return (
    typeof value === 'object' &&
    value !== null &&
    (value as SyncMessage).type === 'invalidate' &&
    typeof (value as SyncMessage).topic === 'string'
  );
}

function emitLocal(topic: InvalidationTopic) {
  for (const listener of [...(listeners.get(topic) ?? [])]) {
    try {
      listener();
    } catch {
      // Un écouteur défaillant ne doit pas priver les autres de la notification.
    }
  }
}

function getChannel(): BroadcastChannel | null {
  if (channel !== undefined) return channel;
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') {
    channel = null;
    return channel;
  }
  channel = new BroadcastChannel(CHANNEL_NAME);
  channel.onmessage = (event: MessageEvent) => {
    if (isSyncMessage(event.data)) emitLocal(event.data.topic);
  };
  return channel;
}

/** À appeler après toute mutation : rafraîchit cet onglet et les autres. */
export function notifyDataChanged(topic: InvalidationTopic): void {
  emitLocal(topic);
  try {
    getChannel()?.postMessage({ type: 'invalidate', topic } satisfies SyncMessage);
  } catch {
    // Canal fermé (onglet en cours de fermeture) : l'onglet courant est déjà à jour.
  }
}

export function subscribeDataChanges(topic: InvalidationTopic, listener: Listener): () => void {
  getChannel();
  let set = listeners.get(topic);
  if (!set) {
    set = new Set();
    listeners.set(topic, set);
  }
  set.add(listener);
  return () => {
    set.delete(listener);
  };
}

/** Tests uniquement. */
export function resetInvalidationBus(): void {
  channel?.close();
  channel = undefined;
  listeners.clear();
}
