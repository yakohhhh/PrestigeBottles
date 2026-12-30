import { describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { groupByWeek, pilotWeekly, recordPilotEvents, valuationEvent } from './pilot-events';

const clientWith = (rpc: () => unknown, rows: unknown[] = []) =>
  ({
    rpc,
    from: () => ({ select: () => ({ gte: () => ({ limit: async () => ({ data: rows, error: null }) }) }) }),
  }) as unknown as SupabaseClient;

describe('indicateurs du pilote (#161)', () => {
  it('envoie le lot en un seul appel, sans identifiant', async () => {
    const rpc = vi.fn(async () => ({ error: null }));
    await recordPilotEvents(['scan', 'cote'], () => clientWith(rpc));
    expect(rpc).toHaveBeenCalledExactlyOnceWith('record_pilot_events', { p_events: ['scan', 'cote'] });
  });

  it('ne fait rien sans base ni événement', async () => {
    const rpc = vi.fn();
    await recordPilotEvents(['scan'], null);
    await recordPilotEvents([], () => clientWith(rpc));
    expect(rpc).not.toHaveBeenCalled();
  });

  it('ne lève jamais : erreur de la base ou client qui plante', async () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
    await expect(recordPilotEvents(['scan'], () => clientWith(async () => ({ error: { message: 'boom' } })))).resolves.toBeUndefined();
    await expect(recordPilotEvents(['scan'], () => { throw new Error('config'); })).resolves.toBeUndefined();
    quiet.mockRestore();
  });

  it('classe une cote, une abstention et une cote à valider', () => {
    expect(valuationEvent({ basis: 'ventes-comparables' })).toBe('cote');
    expect(valuationEvent({ basis: 'donnees-insuffisantes' })).toBe('abstention');
    expect(valuationEvent({ basis: 'donnees-insuffisantes', pending: true })).toBe('a_valider');
  });

  it('regroupe par semaine du lundi, la plus récente d\'abord, en ignorant les événements inconnus', () => {
    const weeks = groupByWeek([
      { day: '2026-12-27', event: 'scan', total: 2 }, // dimanche : semaine du 21
      { day: '2026-12-28', event: 'scan', total: 5 }, // lundi : semaine du 28
      { day: '2026-12-30', event: 'scan', total: 1 },
      { day: '2026-12-30', event: 'abstention', total: 3 },
      { day: '2026-12-30', event: 'inconnu', total: 9 },
    ]);
    expect(weeks.map((w) => w.week)).toEqual(['2026-12-28', '2026-12-21']);
    expect(weeks[0].counts).toMatchObject({ scan: 6, abstention: 3, cote: 0 });
    expect(weeks[1].counts.scan).toBe(2);
  });

  it('lit les compteurs, ou renvoie une liste vide sans base', async () => {
    expect(await pilotWeekly(null)).toEqual([]);
    const weeks = await pilotWeekly(() => clientWith(vi.fn(), [{ day: '2026-12-30', event: 'correction', total: 4 }]));
    expect(weeks).toEqual([expect.objectContaining({ week: '2026-12-28', counts: expect.objectContaining({ correction: 4 }) })]);
  });
});
