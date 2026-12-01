import { describe, expect, it, vi } from 'vitest';
import { FrankfurterClient } from './connectors/frankfurter.connector';
import { FxService, fxPreloadWindows } from './fx';
import { MemoryMarketStore } from './testing/memory-store';
import type { FxRateRecord } from './types';

const rate = (currency: string, date: string, ratePerEur: number, source = 'BCE via Frankfurter'): FxRateRecord => ({ currency, date, ratePerEur, source });

/** Frankfurter indisponible : toute date absente de la base reste sans taux. */
const offline = () => new FrankfurterClient({ fetch: vi.fn(async () => new Response('{}', { status: 503 })), sleep: async () => {} });

function storeWithRates() {
  const store = new MemoryMarketStore();
  // Jours ouvrés de janvier 2024 sauf une semaine sans taux (8 au 19), et un taux isolé en 2026.
  for (let day = 1; day <= 31; day += 1) {
    const date = `2024-01-${String(day).padStart(2, '0')}`;
    const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
    if (weekday === 0 || weekday === 6 || (day >= 8 && day <= 19)) continue;
    store.fx.push(rate('USD', date, 1 + day / 1000));
  }
  store.fx.push(rate('USD', '2026-03-02', 1.2));
  return store;
}

describe('taux BCE lus par période', () => {
  it('périodes par devise : 7 jours avant la première date, coupées au-delà d\'un an d\'écart, EUR ignoré', () => {
    expect(
      fxPreloadWindows([
        { currency: 'usd', day: '2024-01-10' },
        { currency: 'USD', day: '2024-12-20' },
        { currency: 'USD', day: '2026-03-04' },
        { currency: 'GBP', day: '2025-06-01' },
        { currency: 'EUR', day: '2025-06-01' },
        { currency: 'USD', day: 'pas une date' },
      ]),
    ).toEqual([
      { currency: 'GBP', from: '2025-05-25', to: '2025-06-01' },
      { currency: 'USD', from: '2024-01-03', to: '2024-12-20' },
      { currency: 'USD', from: '2026-02-25', to: '2026-03-04' },
    ]);
  });

  it('même taux que la recherche date par date, en une lecture par période', async () => {
    const days = ['2024-01-02', '2024-01-06', '2024-01-08', '2024-01-15', '2024-01-19', '2024-01-22', '2024-01-31', '2026-03-04', '2026-03-12'];
    const reference = new FxService(storeWithRates(), offline());
    const expected = await Promise.all(days.map((day) => reference.quoteFor('USD', `${day}T10:00:00Z`)));

    const store = storeWithRates();
    const find = vi.spyOn(store, 'findFxRate');
    const load = vi.spyOn(store, 'loadFxRates');
    const preloaded = new FxService(store, offline());
    await preloaded.preload(days.map((day) => ({ currency: 'USD', day })));
    expect(await Promise.all(days.map((day) => preloaded.quoteFor('USD', `${day}T10:00:00Z`)))).toEqual(expected);
    // Semaine sans taux (au-delà de 7 jours) et 2026-03-12 : sans taux, comme date par date.
    expect(expected.map((quote) => quote?.date ?? null)).toEqual([
      '2024-01-02', '2024-01-05', '2024-01-05', null, null, '2024-01-22', '2024-01-31', '2026-03-02', null,
    ]);
    expect(load).toHaveBeenCalledTimes(2);
    expect(find).not.toHaveBeenCalled();
    // Date hors des périodes lues : recherche en base comme avant.
    await preloaded.quoteFor('USD', '2025-07-01');
    expect(find).toHaveBeenCalledTimes(1);
  });

  it('n\'écrit que les taux absents ou changés des périodes lues ; hors période, écrit comme avant', async () => {
    const store = storeWithRates();
    const upsert = vi.spyOn(store, 'upsertFxRates');
    const fx = new FxService(store, offline());
    await fx.preload([{ currency: 'USD', day: '2024-01-31' }]);
    const written = await fx.storeRates([
      rate('USD', '2024-01-30', 1.03), // identique
      rate('USD', '2024-01-31', 1.5), // changé
      rate('USD', '2024-01-29', 1.029, 'BCE (autre libellé)'), // même taux, source changée
      rate('USD', '2024-01-27', 1.4), // absent (samedi)
      rate('USD', '2023-06-01', 1.1), // hors période lue
      rate('GBP', '2024-01-30', 0.86), // devise non lue
    ]);
    expect(written).toBe(5);
    expect(upsert.mock.calls[0][0].map((r) => `${r.currency} ${r.date}`)).toEqual(['USD 2024-01-31', 'USD 2024-01-29', 'USD 2024-01-27', 'USD 2023-06-01', 'GBP 2024-01-30']);
    // Les taux écrits servent aux recherches suivantes, sans relecture.
    expect((await fx.quoteFor('USD', '2024-01-28'))?.ratePerEur).toBe(1.4);
    expect(await fx.storeRates([rate('USD', '2024-01-31', 1.5)])).toBe(0);
  });

  it('repli Frankfurter date par date : le taux obtenu sert aussi aux dates voisines (comme une fois en base)', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      const day = url.match(/\/(\d{4}-\d{2}-\d{2})\?/)?.[1];
      return new Response(JSON.stringify({ base: 'EUR', date: day, rates: { CHF: 0.95 } }), { status: 200 });
    });
    const store = new MemoryMarketStore();
    const fx = new FxService(store, new FrankfurterClient({ fetch: fetchMock, sleep: async () => {} }));
    await fx.preload([{ currency: 'CHF', day: '2025-03-10' }, { currency: 'CHF', day: '2025-03-11' }]);
    expect((await fx.quoteFor('CHF', '2025-03-10'))?.ratePerEur).toBe(0.95);
    expect((await fx.quoteFor('CHF', '2025-03-11'))?.date).toBe('2025-03-10');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(store.fx).toEqual([rate('CHF', '2025-03-10', 0.95)]);
  });

  it('repli Frankfurter en échec : plus aucun appel pour les dates suivantes, les taux stockés restent servis', async () => {
    const fetchMock = vi.fn(async () => new Response('{}', { status: 503 }));
    const store = new MemoryMarketStore();
    store.fx.push(rate('USD', '2025-04-02', 1.08));
    const fx = new FxService(store, new FrankfurterClient({ fetch: fetchMock, sleep: async () => {} }));
    expect(await fx.quoteFor('CHF', '2025-03-10')).toBeNull();
    // Une date : l'appel et ses deux nouvelles tentatives ; les suivantes n'appellent plus.
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(await fx.quoteFor('CHF', '2025-03-11')).toBeNull();
    expect(await fx.quoteFor('GBP', '2025-05-02')).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect((await fx.quoteFor('USD', '2025-04-03'))?.ratePerEur).toBe(1.08);
  });

  it('échéance atteinte : aucun appel Frankfurter, la date reste sans taux', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ base: 'EUR', date: '2025-03-10', rates: { CHF: 0.95 } }), { status: 200 }));
    const fx = new FxService(new MemoryMarketStore(), new FrankfurterClient({ fetch: fetchMock, sleep: async () => {} }), Date.now() - 1);
    expect(await fx.quoteFor('CHF', '2025-03-10')).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
