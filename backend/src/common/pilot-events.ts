import type { SupabaseClient } from '@supabase/supabase-js';
import { databaseConfigured, supabaseAdmin } from '../database/supabase-admin';

/**
 * Indicateurs du pilote (#161) : compteurs par jour, en base, sans identifiant
 * d'utilisateur ni traceur tiers. Même module pour le backend embarqué et NestJS.
 */
export const PILOT_EVENTS = ['scan', 'lecture_code_barres', 'lecture_etiquette', 'a_valider', 'cote', 'abstention', 'correction'] as const;
export type PilotEvent = (typeof PILOT_EVENTS)[number];

/** Au-delà, l'événement est perdu : un indicateur ne doit jamais ralentir un scan. */
const DATABASE_TIMEOUT_MS = 1500;

/**
 * Compte un lot d'événements. Ne lève jamais : sans base ou en cas d'erreur, rien n'est compté
 * (shortcut: pas de file ni de nouvel essai, un événement perdu faute de réseau reste perdu).
 */
export async function recordPilotEvents(
  events: PilotEvent[],
  db: (() => SupabaseClient) | null = databaseConfigured() ? supabaseAdmin : null,
): Promise<void> {
  if (!db || events.length === 0) return;
  try {
    const call = db().rpc('record_pilot_events', { p_events: events });
    const bounded = typeof (call as { abortSignal?: unknown }).abortSignal === 'function' ? call.abortSignal(AbortSignal.timeout(DATABASE_TIMEOUT_MS)) : call;
    const { error } = await bounded;
    if (error) console.error('[pilot-events] indicateur non compté :', error.code ?? '', error.message);
  } catch (error) {
    console.error('[pilot-events] indicateur non compté :', error);
  }
}

/** Événement de cote d'une valorisation : à valider (cuvée ou millésime à choisir), cote, ou abstention. */
export function valuationEvent(valuation: { pending?: boolean; basis: string }): PilotEvent {
  if (valuation.pending) return 'a_valider';
  return valuation.basis === 'ventes-comparables' ? 'cote' : 'abstention';
}

export interface PilotWeek {
  /** Lundi de la semaine (UTC), AAAA-MM-JJ. */
  week: string;
  counts: Record<PilotEvent, number>;
}

function mondayOf(day: string): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
  return date.toISOString().slice(0, 10);
}

/** Regroupe les compteurs journaliers par semaine, la plus récente d'abord. */
export function groupByWeek(rows: { day: string; event: string; total: number }[]): PilotWeek[] {
  const weeks = new Map<string, PilotWeek>();
  for (const row of rows) {
    if (!(PILOT_EVENTS as readonly string[]).includes(row.event)) continue;
    const week = mondayOf(row.day);
    const entry = weeks.get(week) ?? { week, counts: Object.fromEntries(PILOT_EVENTS.map((event) => [event, 0])) as Record<PilotEvent, number> };
    entry.counts[row.event as PilotEvent] += row.total;
    weeks.set(week, entry);
  }
  return [...weeks.values()].sort((a, b) => b.week.localeCompare(a.week));
}

/** Indicateurs des 12 dernières semaines ; liste vide sans base ou en cas d'erreur. */
export async function pilotWeekly(db: (() => SupabaseClient) | null = databaseConfigured() ? supabaseAdmin : null): Promise<PilotWeek[]> {
  if (!db) return [];
  try {
    const since = new Date(Date.now() - 84 * 86_400_000).toISOString().slice(0, 10);
    const { data, error } = await db().from('pilot_event_counts').select('day, event, total').gte('day', since).limit(2000);
    if (error) throw new Error(error.message);
    return groupByWeek((data ?? []) as { day: string; event: string; total: number }[]);
  } catch (error) {
    console.error('[pilot-events] lecture impossible :', error);
    return [];
  }
}
