import { describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { MarketValuationService } from '../market-valuation.service';
import { createMarketSources } from '.';
import { LocalSnapshotSource } from './local-snapshot.source';
import { MemoryObservationsSource } from './memory-observations.source';
import { SupabaseObservationsSource } from './supabase-observations.source';

function client(tables: Record<string, unknown[]>, searchHits: unknown[]) {
  const filters: unknown[][] = [];
  const builder = (table: string) => {
    const chain: Record<string, unknown> = {};
    for (const method of ['select', 'eq', 'in', 'gte', 'order', 'limit']) {
      chain[method] = (...args: unknown[]) => {
        filters.push([table, method, ...args]);
        return chain;
      };
    }
    chain.then = (resolve: (value: unknown) => void) => resolve({ data: tables[table] ?? [], error: null });
    return chain;
  };
  return {
    filters,
    client: { from: builder, rpc: async () => ({ data: searchHits, error: null }) } as unknown as SupabaseClient,
  };
}

const recent = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();

describe('SupabaseObservationsSource', () => {
  it('ne renvoie que des ventes conclues et alimente une estimation adossée au marché', async () => {
    const { client: db, filters } = client(
      {
        wine_vintages: [{ id: 'v1' }],
        market_observations: [
          { id: 'a', source_id: 'sothebys', kind: 'enchere_frais_inclus', price_eur: 900, price_eur_75cl: 900, format: 'bouteille', observed_at: recent(20), external_ref: 'L1' },
          { id: 'b', source_id: 'liv-ex', kind: 'transaction_bourse', price_eur: 880, price_eur_75cl: 880, format: 'bouteille', observed_at: recent(40) },
          { id: 'c', source_id: 'christies', kind: 'enchere_marteau', price_eur: 1500, price_eur_75cl: 750, format: 'magnum', observed_at: recent(60), buyer_premium_pct: 25 },
        ],
      },
      [{ wine_id: 'w1', wine_name: 'Château Margaux', similarity: 1 }],
    );
    const source = new SupabaseObservationsSource(() => db, () => true);
    const sales = await source.findComparables({ nom: 'chateau margaux', millesime: '2015' });
    expect(sales.map((s) => [s.source, s.priceEur, s.format])).toEqual([
      ["Sotheby's Wine", 900, 'bouteille'],
      ['Liv-ex', 880, 'bouteille'],
      ["Christie's Wine & Spirits", 1875, 'magnum'],
    ]);
    expect(filters).toContainEqual(['market_observations', 'in', 'kind', ['enchere_marteau', 'enchere_frais_inclus', 'transaction_bourse', 'vente_marketplace', 'vente_plateforme']]);
    const valuation = await new MarketValuationService([source]).estimate({ nom: 'Château Margaux', millesime: '2015' });
    expect(valuation.basis).toBe('ventes-comparables');
    expect(valuation.estimatedMid).toBeGreaterThanOrEqual(880);
    expect(valuation.estimatedMid).toBeLessThanOrEqual(940);
  });

  it('aucun comparable si l\'appariement est incertain ou la base absente', async () => {
    const { client: db } = client({}, [
      { wine_id: 'w1', wine_name: 'Château Pichon Baron', similarity: 0.7 },
      { wine_id: 'w2', wine_name: 'Château Pichon Comtesse', similarity: 0.68 },
    ]);
    expect(await new SupabaseObservationsSource(() => db, () => true).findComparables({ nom: 'Pichon', millesime: '2010' })).toEqual([]);
    expect(await new SupabaseObservationsSource(() => db, () => false).findComparables({ nom: 'Pichon', millesime: '2010' })).toEqual([]);
  });

  it('une Reserva ne reçoit pas les ventes de la Gran Reserva (mention de vieillissement, #196)', async () => {
    const tables = {
      wine_vintages: [{ id: 'v1' }],
      market_observations: [
        { id: 'a', source_id: 'sothebys', kind: 'enchere_frais_inclus', price_eur: 290, price_eur_75cl: 290, format: 'bouteille', observed_at: recent(20) },
      ],
    };
    const { client: granReservaOnly } = client(tables, [
      { wine_id: 'gr', wine_name: 'López de Heredia Viña Tondonia Gran Reserva', similarity: 0.82 },
    ]);
    expect(await new SupabaseObservationsSource(() => granReservaOnly, () => true).findComparables({ nom: 'Viña Tondonia Reserva', millesime: '2012' })).toEqual([]);
    expect(
      await new SupabaseObservationsSource(() => granReservaOnly, () => true).findComparables({ nom: 'Viña Tondonia Gran Reserva', millesime: '2001' }),
    ).toHaveLength(1);

    const { client: both, filters } = client(tables, [
      { wine_id: 'gr', wine_name: 'López de Heredia Viña Tondonia Gran Reserva', similarity: 0.8 },
      { wine_id: 'r', wine_name: 'López de Heredia Viña Tondonia Reserva', similarity: 0.79 },
    ]);
    expect(await new SupabaseObservationsSource(() => both, () => true).findComparables({ nom: 'Viña Tondonia Reserva', millesime: '2012' })).toHaveLength(1);
    expect(filters).toContainEqual(['wine_vintages', 'eq', 'wine_id', 'r']);
  });

  it('lit les ventes en base avec Supabase configuré, sinon dans le stockage mémoire des données de marché', () => {
    const local = new LocalSnapshotSource();
    const withoutDatabase = createMarketSources(local, () => false);
    expect(withoutDatabase).toHaveLength(2);
    expect(withoutDatabase[0]).toBe(local);
    expect(withoutDatabase[1]).toBeInstanceOf(MemoryObservationsSource);
    const withDatabase = createMarketSources(local, () => true);
    expect(withDatabase).toHaveLength(2);
    expect(withDatabase[1]).toBeInstanceOf(SupabaseObservationsSource);
  });
});
