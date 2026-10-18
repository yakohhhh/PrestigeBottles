import { describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { buildIndexSeries, MarketQueryService, mapMarketWine, mapSourceRow } from './market-query.service';
import { SOURCE_REGISTRY } from './registry';

/** Faux client PostgREST : enregistre la chaîne d'appels et renvoie un résultat fixé par table. */
function fakeClient(results: Record<string, { data: unknown; count?: number }>, rpc: Record<string, unknown> = {}) {
  const calls: { table: string; method: string; args: unknown[] }[] = [];
  const builder = (table: string) => {
    const chain: Record<string, unknown> = {};
    for (const method of ['select', 'eq', 'in', 'gt', 'lt', 'gte', 'order', 'range', 'limit', 'maybeSingle']) {
      chain[method] = (...args: unknown[]) => {
        calls.push({ table, method, args });
        return chain;
      };
    }
    chain.then = (resolve: (value: unknown) => void) => resolve({ data: results[table]?.data ?? [], count: results[table]?.count ?? null, error: null });
    return chain;
  };
  const client = {
    from: (table: string) => builder(table),
    rpc: async (name: string, args: unknown) => {
      calls.push({ table: `rpc:${name}`, method: 'rpc', args: [args] });
      return { data: rpc[name] ?? [], error: null };
    },
  };
  return { client: client as unknown as SupabaseClient, calls };
}

const WINE_ROW = {
  wine_vintage_id: 'v1',
  wine_id: 'w1',
  wine_slug: 'chateau-margaux',
  wine_name: 'Château Margaux',
  vintage: '2015',
  wine_type: 'vin_rouge',
  region: 'Bordeaux',
  country: 'FR',
  classification: 'Premier Grand Cru Classé en 1855',
  producer_name: 'Château Margaux',
  appellation_name: 'Margaux',
  lwin7: null,
  lwin11: null,
  basis: 'ventes-comparables',
  estimate_low: '880.00',
  estimate_mid: '920.00',
  estimate_high: '960.00',
  comparables_count: 4,
  sources_count: 3,
  is_eligible: true,
  trend_12m_pct: '4.50',
  computed_at: '2026-10-18T05:00:00Z',
};

describe('MarketQueryService sans base configurée', () => {
  const service = new MarketQueryService(() => {
    throw new Error('aucun accès base attendu');
  }, () => false);

  it('renvoie des réponses vides bien formées, jamais d\'exception', async () => {
    const overview = await service.overview();
    expect(overview).toMatchObject({
      databaseConfigured: false,
      totals: { wines: 0, vintages: 0, eligibleVintages: 0, observations: 0, auctionResults12m: 0, sourcesTotal: SOURCE_REGISTRY.length },
      indices: [],
      topMovers: { up: [], down: [] },
      latestAuctions: [],
    });
    expect(overview.sources.map((s) => s.id)).toEqual(SOURCE_REGISTRY.map((s) => s.id));
    expect(overview.sources.find((s) => s.id === 'frankfurter-bce')).toMatchObject({ configured: true, lastStatus: null });
    expect(await service.listWines({ page: 2, pageSize: 10 })).toEqual({ items: [], total: 0, page: 2, pageSize: 10, totalPages: 1 });
    expect(await service.auctions()).toMatchObject({ items: [], total: 0 });
    expect(await service.syncRuns()).toEqual([]);
    await expect(service.wineDetail('00000000-0000-4000-8000-000000000000')).rejects.toThrow(/introuvable/);
  });
});

describe('MarketQueryService avec Supabase', () => {
  it('liste les vins éligibles par défaut, triés par estimation', async () => {
    const { client, calls } = fakeClient({ market_wines: { data: [WINE_ROW], count: 1 } });
    const result = await new MarketQueryService(() => client, () => true).listWines({ region: 'Bordeaux' });
    expect(result).toMatchObject({ total: 1, page: 1, pageSize: 20, totalPages: 1 });
    expect(result.items[0]).toMatchObject({ wineName: 'Château Margaux', estimateMid: 920, trend12mPct: 4.5, isEligible: true });
    const methods = calls.map((c) => [c.method, ...c.args]);
    expect(methods).toContainEqual(['eq', 'is_eligible', true]);
    expect(methods).toContainEqual(['eq', 'region', 'Bordeaux']);
    expect(methods).toContainEqual(['order', 'estimate_mid', { ascending: false, nullsFirst: false }]);
    expect(methods).toContainEqual(['range', 0, 19]);
  });

  it('recherche via search_wines (insensible aux accents) et inclut les non éligibles sur demande', async () => {
    const { client, calls } = fakeClient({ market_wines: { data: [], count: 0 } }, { search_wines: [{ wine_id: 'w1' }] });
    await new MarketQueryService(() => client, () => true).listWines({ search: 'Château  MARGAUX', eligibleOnly: false });
    expect(calls[0]).toEqual({ table: 'rpc:search_wines', method: 'rpc', args: [{ query: 'chateau margaux', max_results: 100 }] });
    expect(calls.map((c) => [c.method, ...c.args])).toContainEqual(['in', 'wine_id', ['w1']]);
    expect(calls.some((c) => c.method === 'eq' && c.args[0] === 'is_eligible')).toBe(false);
  });

  it('calcule « configured » depuis l\'environnement, jamais depuis la base', () => {
    const status = mapSourceRow({ id: 'liv-ex', name: 'Liv-ex', kind: 'bourse', access: 'cle_api', required_env: ['PB_TEST_ABSENT_VAR'], enabled: true, observations_count: '12' });
    expect(status).toMatchObject({ configured: false, observationsCount: 12, requiredEnv: ['PB_TEST_ABSENT_VAR'] });
    expect(mapMarketWine({ ...WINE_ROW, basis: null, is_eligible: null })).toMatchObject({ basis: 'donnees-insuffisantes', isEligible: false });
  });
});

describe('séries d\'indices', () => {
  it('calcule dernier point et variations 30 j / 12 mois, PB-ALL en premier', () => {
    const series = buildIndexSeries([
      { index_code: 'PB-BORDEAUX', point_date: '2026-10-18', value: '100', constituents: 3 },
      { index_code: 'PB-ALL', point_date: '2025-10-01', value: '100', constituents: 10 },
      { index_code: 'PB-ALL', point_date: '2026-09-15', value: '110', constituents: 12 },
      { index_code: 'PB-ALL', point_date: '2026-10-18', value: '121', constituents: 12 },
    ]);
    expect(series.map((s) => s.code)).toEqual(['PB-ALL', 'PB-BORDEAUX']);
    expect(series[0]).toMatchObject({ label: 'Indice Prestige Bottles — tout le périmètre', latest: 121, change30dPct: 10, change12mPct: 21 });
    expect(series[1]).toMatchObject({ latest: 100, change30dPct: null, change12mPct: null });
  });
});
