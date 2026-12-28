import { describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { buildIndexSeries, consecutiveFailures, MarketQueryService, mapMarketWine, mapSourceRow } from './market-query.service';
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

  it('classe une recherche par pertinence, puis découpe la page (#260)', async () => {
    const row = (wineId: string, name: string, vintage: string, mid: string) => ({ ...WINE_ROW, wine_vintage_id: `${wineId}-${vintage}`, wine_id: wineId, wine_name: name, vintage, estimate_mid: mid });
    // market_wines renvoie l'ordre de la cote (décroissante) : Latour et Yquem avant Margaux.
    const { client, calls } = fakeClient(
      {
        market_wines: {
          data: [row('latour', 'Château Latour', '2010', '1500'), row('yquem', "Château d'Yquem", '2001', '1100'), row('margaux', 'Château Margaux', '2015', '920'), row('margaux', 'Château Margaux', '2005', '700'), row('pavillon', 'Pavillon Rouge du Château Margaux', '2015', '250')],
          count: 5,
        },
        wines: { data: [{ id: 'margaux', metadata: { aliases: ['Margaux'] } }] },
      },
      {
        search_wines: [
          { wine_id: 'latour', wine_name: 'Château Latour', similarity: 0.52 },
          { wine_id: 'yquem', wine_name: "Château d'Yquem", similarity: 0.41 },
          { wine_id: 'pavillon', wine_name: 'Pavillon Rouge du Château Margaux', similarity: 0.45 },
          { wine_id: 'margaux', wine_name: 'Château Margaux', similarity: 0.5 },
        ],
      },
    );
    const service = new MarketQueryService(() => client, () => true);
    const first = await service.listWines({ search: 'chateau margaux', pageSize: 2 });
    expect(first.items.map((w) => `${w.wineName} ${w.vintage}`)).toEqual(['Château Margaux 2015', 'Château Margaux 2005']);
    expect(first).toMatchObject({ total: 5, page: 1, pageSize: 2, totalPages: 3 });
    const methods = calls.map((c) => [c.table, c.method, ...c.args]);
    expect(methods).toContainEqual(['wines', 'in', 'id', ['latour', 'yquem', 'pavillon', 'margaux']]);
    // Tout le résultat de la recherche est lu pour être classé, pas seulement la page.
    expect(methods).toContainEqual(['market_wines', 'range', 0, 999]);
    const second = await service.listWines({ search: 'chateau margaux', pageSize: 2, page: 2 });
    expect(second.items.map((w) => w.wineName)).toEqual(['Pavillon Rouge du Château Margaux', 'Château Latour']);
    // Un tri explicite l'emporte sur la pertinence et reste paginé côté base.
    calls.length = 0;
    const sorted = await service.listWines({ search: 'chateau margaux', sortBy: 'estimateMid', pageSize: 2, page: 2 });
    expect(sorted.items[0].wineName).toBe('Château Latour');
    expect(calls.map((c) => [c.method, ...c.args])).toContainEqual(['range', 2, 3]);
  });

  it('enchères : filtre par pays (toutes ses régions) et compteurs par région (#260)', async () => {
    const { client, calls } = fakeClient(
      { auction_results: { data: [], count: 0 } },
      { auction_region_counts: [{ region: 'Rioja', auctions: '7' }, { region: 'Rhone', auctions: 20 }] },
    );
    const page = await new MarketQueryService(() => client, () => true).auctions({ country: 'ES' });
    expect(page.regionCounts).toEqual({ Rioja: 7, Rhone: 20 });
    const regionFilter = calls.find((c) => c.table === 'auction_results' && c.method === 'in');
    expect(regionFilter?.args[0]).toBe('region');
    expect(regionFilter?.args[1]).toEqual(expect.arrayContaining(['Rioja', 'RiberaDelDuero', 'Priorat', 'Jerez', 'EspagneAutre']));
    expect(regionFilter?.args[1]).not.toContain('Bordeaux');
    // Une région précise l'emporte sur le pays.
    calls.length = 0;
    await new MarketQueryService(() => client, () => true).auctions({ country: 'FR', region: 'Rhone' });
    expect(calls.map((c) => [c.method, ...c.args])).toContainEqual(['eq', 'region', 'Rhone']);
    expect(calls.some((c) => c.table === 'auction_results' && c.method === 'in')).toBe(false);
  });

  it('enchères : sans la fonction SQL des compteurs (migration absente), la liste reste servie', async () => {
    const { client } = fakeClient({ auction_results: { data: [], count: 0 } });
    const broken = { ...client, rpc: async () => ({ data: null, error: { message: 'Could not find the function public.auction_region_counts' } }) } as unknown as SupabaseClient;
    expect(await new MarketQueryService(() => broken, () => true).auctions()).toMatchObject({ items: [], total: 0, regionCounts: null });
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

describe('échecs d\'affilée par source (#161)', () => {
  const runs = (...rows: [string, string][]) => rows.map(([source_id, status]) => ({ source_id, status }));

  it('compte les échecs récents, un succès ou un partiel ferme la série', () => {
    const counts = consecutiveFailures(runs(['a', 'echec'], ['a', 'echec'], ['a', 'succes'], ['a', 'echec'], ['b', 'partiel'], ['b', 'echec'], ['c', 'succes']));
    expect(counts.get('a')).toBe(2);
    expect(counts.get('b')).toBeUndefined();
    expect(counts.get('c')).toBeUndefined();
  });

  it('ignore les passages en cours et ignorés', () => {
    expect(consecutiveFailures(runs(['a', 'en_cours'], ['a', 'echec'], ['a', 'ignore'], ['a', 'echec'], ['a', 'succes'])).get('a')).toBe(2);
  });

  it('est renvoyé par sources() avec Supabase, à 0 sans échec', async () => {
    const { client } = fakeClient({
      market_sources: { data: [{ id: 'lwin', name: 'LWIN', kind: 'referentiel', access: 'import' }, { id: 'frankfurter-bce', name: 'BCE', kind: 'change', access: 'api' }] },
      sync_runs: { data: runs(['lwin', 'echec'], ['lwin', 'echec'], ['frankfurter-bce', 'succes']) },
    });
    const sources = await new MarketQueryService(() => client, () => true).sources();
    expect(sources.find((s) => s.id === 'lwin')?.consecutiveFailures).toBe(2);
    expect(sources.find((s) => s.id === 'frankfurter-bce')?.consecutiveFailures).toBe(0);
  });
});
