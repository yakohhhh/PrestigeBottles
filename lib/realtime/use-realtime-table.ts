'use client';

import { useEffect, useRef, useState } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { getBrowserSupabase } from '@/lib/supabase/browser';
import type { TableChange, TableSubscription } from './types';

/** Statut d'un abonnement : `live` une fois confirmé, `polling` sinon. */
export type SubscriptionStatus = 'live' | 'polling';

let channelSequence = 0;

/**
 * S'abonne aux changements `postgres_changes` d'une ou plusieurs tables
 * publiques sur un seul canal Supabase Realtime.
 *
 * Renvoie `polling` tant que l'abonnement n'est pas confirmé, quand Supabase
 * n'est pas configuré ou quand le canal tombe : l'appelant bascule alors sur
 * l'actualisation périodique. Le canal est retiré au démontage.
 */
export function useRealtimeTables(
  subscriptions: readonly TableSubscription[],
  onChange: (change: TableChange) => void,
  enabled = true,
): SubscriptionStatus {
  const [state, setState] = useState<{ key: string; status: SubscriptionStatus }>({ key: '', status: 'polling' });
  const onChangeRef = useRef(onChange);
  useEffect(() => {
    onChangeRef.current = onChange;
  });

  // Clé stable : un nouveau tableau littéral à chaque rendu ne réabonne pas.
  const key = enabled ? JSON.stringify(subscriptions) : '';

  useEffect(() => {
    if (!key) return;
    const supabase = getBrowserSupabase();
    if (!supabase) return;

    const specs = JSON.parse(key) as TableSubscription[];
    if (specs.length === 0) return;

    let channel: RealtimeChannel = supabase.channel(`pb-${++channelSequence}`, {
      config: { postgres_changes_options: { wait: true } },
    });
    for (const spec of specs) {
      channel = channel.on(
        'postgres_changes',
        {
          event: spec.event ?? '*',
          schema: 'public',
          table: spec.table,
          ...(spec.filter ? { filter: spec.filter } : {}),
        },
        (payload: {
          eventType: TableChange['eventType'];
          new: Record<string, unknown>;
          old: Record<string, unknown>;
        }) => {
          onChangeRef.current({
            table: spec.table,
            eventType: payload.eventType,
            new: payload.new ?? {},
            old: payload.old ?? {},
          });
        },
      );
    }

    let active = true;
    channel.subscribe((status) => {
      if (!active) return;
      setState({ key, status: status === 'SUBSCRIBED' ? 'live' : 'polling' });
    });

    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, [key]);

  // Statut d'un abonnement précédent (autres tables/filtres) : ignoré.
  return state.key === key && key ? state.status : 'polling';
}

/** Variante mono-table de `useRealtimeTables`. */
export function useRealtimeTable({
  table,
  filter,
  event,
  onChange,
  enabled = true,
}: TableSubscription & { onChange: (change: TableChange) => void; enabled?: boolean }): SubscriptionStatus {
  return useRealtimeTables([{ table, filter, event }], onChange, enabled);
}
