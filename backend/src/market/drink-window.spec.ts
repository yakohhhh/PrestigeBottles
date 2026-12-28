import { describe, expect, it } from 'vitest';
import { computeDrinkWindow, type SourcedDrinkRange } from './drink-window';

const NOW = new Date('2026-12-18T12:00:00Z');
const range = (fromYear: number, toYear: number, source = 'grapeminds, fiche du vin'): SourcedDrinkRange => ({ fromYear, toYear, source });

describe('computeDrinkWindow (#79)', () => {
  it('sans source, aucune fenêtre : jamais d\'estimation par région', () => {
    expect(computeDrinkWindow(null, '2010', NOW)).toBeNull();
    expect(computeDrinkWindow(undefined, '2010', NOW)).toBeNull();
    expect(computeDrinkWindow(range(2015, 2030, '  '), '2010', NOW)).toBeNull();
  });

  it('La Rioja Alta Gran Reserva 904 2010 n\'est plus « dépassée » sans source', () => {
    // Ancien barème « Autre » (3 à 15 ans) : 2013–2025, donc « dépassée » en 2026.
    expect(computeDrinkWindow(null, '2010', NOW)).toBeNull();
  });

  it('cite la source de la fenêtre', () => {
    expect(computeDrinkWindow(range(2020, 2040), '2010', NOW)).toMatchObject({ from: 2020, to: 2040, source: 'grapeminds, fiche du vin' });
  });

  it('null pour une cuvée non millésimée ou une plage incohérente', () => {
    expect(computeDrinkWindow(range(2020, 2040), 'NV', NOW)).toBeNull();
    expect(computeDrinkWindow(range(2040, 2020), '2010', NOW)).toBeNull();
  });

  it('statuts : en garde, apogée, à boire, dépassée', () => {
    expect(computeDrinkWindow(range(2030, 2050), '2020', NOW)).toMatchObject({ status: 'en-garde' });
    expect(computeDrinkWindow(range(2030, 2050), '2020', NOW)!.position).toBeLessThan(0);
    expect(computeDrinkWindow(range(2020, 2040), '2015', NOW)).toMatchObject({ status: 'apogee' });
    expect(computeDrinkWindow(range(2010, 2030), '2005', NOW)).toMatchObject({ status: 'a-boire' });
    expect(computeDrinkWindow(range(2010, 2020), '2005', NOW)).toMatchObject({ status: 'depassee' });
    expect(computeDrinkWindow(range(2010, 2020), '2005', NOW)!.position).toBeGreaterThan(1);
  });

  it('est déterministe', () => {
    expect(computeDrinkWindow(range(2020, 2040), '2016', NOW)).toEqual(computeDrinkWindow(range(2020, 2040), '2016', NOW));
  });
});
