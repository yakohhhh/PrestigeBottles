import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { FrankfurterClient } from './connectors/frankfurter.connector';
import { MIN_INDEX_CONSTITUENTS } from './contract';
import { MarketIngestionService } from './ingestion.service';
import { unavailableIndices } from './market-query.service';
import { observationsChanged } from './market-sync.service';
import { MarketSummaryService } from './market-summary.service';
import { MemoryMarketQueries } from './memory-query.service';
import { MemoryMarketStore } from './memory-store';
import type { RawObservation } from './types';

/**
 * #252 : les indices repartent des cotes courantes. Quand les ventes d'une
 * source sortent de son jeu de données, les cotes disparaissent, et les
 * indices avec elles (plus de « 100 pts » figé) ; le compteur de la source ne
 * compte plus que les observations actives.
 */

const DAY = 86_400_000;
const daysAgo = (days: number) => new Date(Date.now() - days * DAY).toISOString();
const WINES = ['Château Margaux', 'Château Latour', 'Château Lafite Rothschild'];

function sales(): RawObservation[] {
  return WINES.flatMap((wineName, w) =>
    [900, 920, 950, 880].map((price, i) => ({
      wineName,
      vintage: '2015',
      kind: 'enchere_frais_inclus' as const,
      price: price + w * 100,
      currency: 'EUR',
      observedAt: daysAgo(20 + i * 30),
      venue: "Christie's",
      lotNumber: `${w}-${i}`,
      externalRef: `lot-${w}-${i}`,
      license: 'test',
    })),
  );
}

async function pipeline() {
  const store = MemoryMarketStore.withReferentiel();
  const ingestion = new MarketIngestionService(store, new FrankfurterClient({ fetch: async () => new Response('{}', { status: 500 }), sleep: async () => {} }));
  const summaries = new MarketSummaryService(store);
  const sync = async (observations: RawObservation[], externalRefs: string[]) => {
    const report = await ingestion.ingest(
      { itemsFetched: observations.length, observations, dataset: { externalRefs, version: '2026-11-24' } },
      { sourceId: 'faits-publics', runId: null },
    );
    if (observationsChanged(report)) await store.refreshObservationCount('faits-publics');
    await summaries.recompute(report.affectedVintageIds);
    return report;
  };
  return { store, sync, queries: new MemoryMarketQueries(store) };
}

describe('indices et retrait des cotes (#252)', () => {
  it('trois vins cotés publient PB-ALL et PB-BORDEAUX ; leur retrait supprime les séries', async () => {
    const { store, sync, queries } = await pipeline();
    const all = sales();
    await sync(all, all.map((o) => o.externalRef!));

    let overview = await queries.overview();
    expect(overview.indices.map((i) => [i.code, i.latest])).toEqual([
      ['PB-ALL', 100],
      ['PB-BORDEAUX', 100],
    ]);
    expect(overview.unavailableIndices).toEqual([]);
    expect(store.sources.find((s) => s.id === 'faits-publics')?.observationsCount).toBe(12);

    // Toutes les ventes sortent du jeu (retrait de légalité, comme Waddington's) : aucune cote, aucun indice.
    const report = await sync([], []);
    expect(report.dataset).toMatchObject({ excluded: 12 });
    overview = await queries.overview();
    expect(overview.indices).toEqual([]);
    expect(store.indexPoints).toEqual([]);
    expect(overview.unavailableIndices).toEqual([
      { code: 'PB-ALL', label: 'Indice Prestige Bottles — tout le périmètre', constituents: 0, required: MIN_INDEX_CONSTITUENTS },
    ]);
    // Compteur de la source : observations actives seulement (546 → 167 en production).
    expect(store.sources.find((s) => s.id === 'faits-publics')?.observationsCount).toBe(0);
  });

  it('un indice qui retombe sous le seuil perd toute sa série, les autres la gardent', async () => {
    const { store, sync, queries } = await pipeline();
    const all = sales();
    await sync(all, all.map((o) => o.externalRef!));
    expect(store.indexPoints.map((p) => p.indexCode).sort()).toEqual(['PB-ALL', 'PB-BORDEAUX']);

    // Les ventes du troisième vin sortent du jeu : 2 vins cotés sur 3 requis.
    const kept = all.filter((o) => o.wineName !== 'Château Lafite Rothschild');
    await sync(kept, kept.map((o) => o.externalRef!));
    const overview = await queries.overview();
    expect(overview.indices).toEqual([]);
    expect(overview.unavailableIndices.map((i) => [i.code, i.constituents])).toEqual([
      ['PB-ALL', 2],
      ['PB-BORDEAUX', 2],
    ]);
    expect(store.sources.find((s) => s.id === 'faits-publics')?.observationsCount).toBe(8);
  });

  it('unavailableIndices : PB-ALL toujours listé, régions et PB-ES dès un vin coté, indices publiés exclus', () => {
    expect(unavailableIndices([], [])).toEqual([{ code: 'PB-ALL', label: 'Indice Prestige Bottles — tout le périmètre', constituents: 0, required: 3 }]);
    const rated = [
      { region: 'Rioja', country: 'ES' },
      { region: 'Rioja', country: 'ES' },
      { region: 'Bordeaux', country: 'FR' },
      { region: 'Bordeaux', country: 'FR' },
      { region: 'Bordeaux', country: 'FR' },
    ];
    expect(unavailableIndices(rated, ['PB-ALL', 'PB-BORDEAUX']).map((i) => [i.code, i.constituents])).toEqual([
      ['PB-ES', 2],
      ['PB-RIOJA', 2],
    ]);
  });

  it('la migration supprime les séries sous le seuil et recompte les observations actives', () => {
    const sql = readFileSync(resolve(__dirname, '../../../supabase/migrations/20261124000100_indices_sans_cotes_retirees.sql'), 'utf8');
    expect(sql).toContain(`min_constituents constant integer := ${MIN_INDEX_CONSTITUENTS};`);
    expect(sql).toMatch(/delete from public\.market_index_points p\s+where not \(p\.index_code = any \(published\)\)/);
    expect(sql).toContain('select public.refresh_market_indices();');
    expect(sql).toMatch(/where o\.source_id = s\.id and not o\.excluded/);
  });
});
