import { describe, expect, it } from 'vitest';
import { computeDrinkWindow } from './drink-window';

const CURRENT_YEAR = new Date().getFullYear();

describe('computeDrinkWindow (#79)', () => {
  it('retourne null pour une cuvée non millésimée', () => {
    expect(computeDrinkWindow('Champagne', 'NV')).toBeNull();
  });

  it('calcule la fenêtre par région à partir du millésime', () => {
    const window = computeDrinkWindow('Bordeaux', '2015');
    expect(window).toMatchObject({ from: 2023, to: 2050 });
  });

  it('identifie une bouteille en phase de garde', () => {
    const window = computeDrinkWindow('Bordeaux', String(CURRENT_YEAR - 2))!;
    expect(window.status).toBe('en-garde');
    expect(window.position).toBeLessThan(0);
    expect(window.label).toContain('garde');
  });

  it('identifie une bouteille à son apogée', () => {
    // Bordeaux : fenêtre from = millésime + 8, to = millésime + 35.
    const window = computeDrinkWindow('Bordeaux', String(CURRENT_YEAR - 10))!;
    expect(window.status).toBe('apogee');
    expect(window.position).toBeGreaterThanOrEqual(0);
    expect(window.position).toBeLessThanOrEqual(0.5);
  });

  it('identifie la seconde moitié de fenêtre (à boire)', () => {
    const window = computeDrinkWindow('Bordeaux', String(CURRENT_YEAR - 30))!;
    expect(window.status).toBe('a-boire');
    expect(window.position).toBeGreaterThan(0.5);
    expect(window.position).toBeLessThanOrEqual(1);
  });

  it('identifie une fenêtre dépassée', () => {
    const window = computeDrinkWindow('Provence', String(CURRENT_YEAR - 11))!;
    expect(window.status).toBe('depassee');
    expect(window.position).toBeGreaterThan(1);
  });

  it('utilise la fenêtre générique pour une région inconnue', () => {
    const window = computeDrinkWindow('Autre', '2020')!;
    expect(window).toMatchObject({ from: 2023, to: 2035 });
  });

  it('est déterministe', () => {
    expect(computeDrinkWindow('Bourgogne', '2016')).toEqual(computeDrinkWindow('Bourgogne', '2016'));
  });
});
