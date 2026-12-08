import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { autoSyncBlockedReason, autoSyncIntervalMinutes, firstAutoSyncRun, lastAutoSyncRun, startMarketAutoSync, stopMarketAutoSync } from './auto-sync';
import { FrankfurterClient } from './connectors/frankfurter.connector';
import type { SyncRunSummary } from './contract';
import { createMarketDataServices, marketStorageMode } from './create-services';
import { MarketIngestionService } from './ingestion.service';
import { MemoryMarketQueries } from './memory-query.service';
import { MemoryMarketStore, trigramSimilarity } from './memory-store';
import { MarketSummaryService } from './market-summary.service';
import { REFERENTIEL_APPELLATIONS, REFERENTIEL_PRODUCERS, REFERENTIEL_WINES } from './referentiel.data';
import { SOURCE_REGISTRY } from './registry';
import type { RawObservation } from './types';

const DAY = 86_400_000;
const daysAgo = (days: number) => new Date(Date.now() - days * DAY).toISOString();

function obs(overrides: Partial<RawObservation>): RawObservation {
  return {
    wineName: 'Château Margaux',
    vintage: '2015',
    kind: 'enchere_frais_inclus',
    price: 900,
    currency: 'EUR',
    observedAt: daysAgo(30),
    license: 'test',
    ...overrides,
  };
}

/** Stockage en mémoire alimenté par le vrai pipeline (ingestion + synthèses + indices). */
async function populated() {
  const store = MemoryMarketStore.withReferentiel();
  const ingestion = new MarketIngestionService(store, new FrankfurterClient({ fetch: async () => new Response('{}', { status: 500 }), sleep: async () => {} }));
  const auctions = [920, 900, 950, 880].map((price, i) =>
    obs({ price, externalRef: `lot-${i}`, venue: "Christie's", observedAt: daysAgo(20 + i * 30), lotNumber: String(i) }),
  );
  const offers = [
    obs({ wineName: 'Krug Grande Cuvée', vintage: 'NV', kind: 'prix_marchand', price: 240, observedAt: daysAgo(10), externalRef: 'op-1', venue: 'Cave A' }),
    obs({ wineName: 'Krug Grande Cuvée', vintage: 'NV', kind: 'prix_marchand', price: 260, observedAt: daysAgo(40), externalRef: 'op-2', venue: 'Cave B' }),
    // Sous le seuil : jamais ingéré.
    obs({ wineName: 'Dom Pérignon', vintage: '2013', kind: 'prix_marchand', price: 30, externalRef: 'op-3' }),
  ];
  await ingestion.ingest({ itemsFetched: 4, observations: auctions }, { sourceId: 'christies', runId: null });
  const report = await ingestion.ingest({ itemsFetched: 3, observations: offers }, { sourceId: 'open-prices', runId: null });
  expect(report.reasons).toEqual({ prix_inferieur_seuil: 1 });
  const vintages = store.wines.flatMap((w) => w.vintages.map((v) => v.id));
  await new MarketSummaryService(store).recompute(vintages);
  const run = await store.startRun('open-prices', 'cron');
  await store.finishRun(run.id, { status: 'succes', itemsFetched: 3, itemsInserted: 2, itemsUpdated: 0, itemsRejected: 1, rejectionReasons: { prix_inferieur_seuil: 1 }, error: null });
  await store.updateSource('open-prices', { lastSyncAt: new Date().toISOString(), lastStatus: 'succes', lastError: null });
  await store.refreshObservationCount('open-prices');
  return { store, queries: new MemoryMarketQueries(store) };
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
  stopMarketAutoSync();
});

describe('référentiel de départ', () => {
  it('est chargé en mémoire tel que le seed SQL (aucun prix)', () => {
    const store = MemoryMarketStore.withReferentiel();
    expect(store.appellations).toHaveLength(REFERENTIEL_APPELLATIONS.length);
    expect(store.producers).toHaveLength(REFERENTIEL_PRODUCERS.length);
    expect(store.wines).toHaveLength(REFERENTIEL_WINES.length);
    expect(store.observations).toHaveLength(0);
    expect(store.wines.find((w) => w.slug === 'krug-grande-cuvee')).toMatchObject({ aliases: ['Krug Grande Cuvee'], wineType: 'champagne', region: 'Champagne' });
    store.loadReferentiel();
    expect(store.wines).toHaveLength(REFERENTIEL_WINES.length);
  });

  it('supabase/seed/referentiel.sql est à jour avec referentiel.data.ts', () => {
    const script = resolve(__dirname, '../../../scripts/generate-referentiel-seed.mjs');
    expect(execFileSync(process.execPath, [script, '--check'], { encoding: 'utf8' })).toContain('à jour');
  });
});

describe('MemoryMarketQueries (parité avec les vues Supabase)', () => {
  it('overview : totaux, indices, ventes récentes, stockage « memoire »', async () => {
    const { queries } = await populated();
    const overview = await queries.overview();
    expect(overview).toMatchObject({
      databaseConfigured: false,
      storage: 'memoire',
      totals: { wines: REFERENTIEL_WINES.length, vintages: 2, eligibleVintages: 2, observations: 6, auctionResults12m: 4, sourcesTotal: SOURCE_REGISTRY.length },
    });
    // Un seul vin coté : aucun indice publié (3 requis), pas de « 100 pts » (#252).
    expect(overview.indices).toEqual([]);
    expect(overview.unavailableIndices).toEqual([
      { code: 'PB-ALL', label: 'Indice Prestige Bottles — tout le périmètre', constituents: 1, required: 3 },
      { code: 'PB-BORDEAUX', label: 'Bordeaux', constituents: 1, required: 3 },
    ]);
    expect(overview.latestAuctions.map((a) => a.price)).toEqual([920, 900, 950, 880]);
    expect(overview.latestAuctions[0]).toMatchObject({ wineName: 'Château Margaux', vintage: '2015', region: 'Bordeaux', venue: "Christie's" });
    // Derniers prix toutes natures : ventes et prix relevés, chacun avec sa nature.
    expect(overview.latestPrices).toHaveLength(6);
    expect(new Set(overview.latestPrices.map((p) => p.kind))).toContain('prix_marchand');
    expect(overview.latestPrices.map((p) => p.observedAt)).toEqual([...overview.latestPrices.map((p) => p.observedAt)].sort().reverse());
    expect(overview.sources.map((s) => s.id)).toEqual(SOURCE_REGISTRY.map((s) => s.id));
    expect(overview.sources.find((s) => s.id === 'open-prices')).toMatchObject({ lastStatus: 'succes', observationsCount: 2, configured: true });
  });

  it('liste les millésimes éligibles avec la cote ou les prix marchands, filtres et tri', async () => {
    const { queries } = await populated();
    const all = await queries.listWines();
    expect(all.total).toBe(2);
    expect(all.items.map((w) => w.wineName)).toEqual(['Château Margaux', 'Krug Grande Cuvée']);
    expect(all.items[0]).toMatchObject({ basis: 'ventes-comparables', comparablesCount: 4, auctionResults12m: 4, isEligible: true, liquidityScore: expect.any(Number) });
    // Prix marchands : contexte, jamais une cote ni une liquidité.
    expect(all.items[1]).toMatchObject({
      basis: 'donnees-insuffisantes',
      estimateMid: null,
      retailMinEur: 240,
      retailAvgEur: 250,
      retailMaxEur: 260,
      comparablesCount: 0,
      liquidityScore: null,
      trend12mPct: null,
      producerName: 'Krug',
      appellationName: 'Champagne',
    });
    expect((await queries.listWines({ region: 'Champagne' })).items.map((w) => w.wineName)).toEqual(['Krug Grande Cuvée']);
    expect((await queries.listWines({ search: 'krug grande' })).total).toBe(1);
    expect((await queries.listWines({ search: 'xyzxyz' })).total).toBe(0);
    expect((await queries.listWines({ sortBy: 'wineName' })).items[0].wineName).toBe('Château Margaux');
    expect(await queries.listWines({ page: 2, pageSize: 1 })).toMatchObject({ total: 2, page: 2, pageSize: 1, totalPages: 2 });
  });

  it('recherche classée par pertinence et enchères filtrées par pays, avec compteurs (#260)', async () => {
    const { store, queries } = await populated();
    // Latour, plus cher, passe devant Margaux au tri par cote ; pas à la recherche « chateau margaux ».
    const ingestion = new MarketIngestionService(store, new FrankfurterClient({ fetch: async () => new Response('{}', { status: 500 }), sleep: async () => {} }));
    const latour = [1500, 1450, 1550].map((price, i) =>
      obs({ wineName: 'Château Latour', vintage: '2010', price, externalRef: `latour-${i}`, venue: "Christie's", observedAt: daysAgo(15 + i * 30) }),
    );
    await ingestion.ingest({ itemsFetched: 3, observations: latour }, { sourceId: 'christies', runId: null });
    await new MarketSummaryService(store).recompute(store.wines.flatMap((w) => w.vintages.map((v) => v.id)));

    expect((await queries.listWines()).items[0].wineName).toBe('Château Latour');
    const found = await queries.listWines({ search: 'chateau margaux' });
    expect(found.items[0].wineName).toBe('Château Margaux');
    expect(found.items.map((w) => w.wineName)).toContain('Château Latour');
    expect((await queries.listWines({ search: 'chateau margaux', sortBy: 'estimateMid' })).items[0].wineName).toBe('Château Latour');

    const all = await queries.auctions();
    expect(all.regionCounts).toEqual({ Bordeaux: 7 });
    expect((await queries.auctions({ country: 'FR' })).total).toBe(7);
    expect(await queries.auctions({ country: 'ES' })).toMatchObject({ items: [], total: 0, regionCounts: { Bordeaux: 7 } });
  });

  it('détail : ventes conclues et prix marchands séparés ; enchères ; journal', async () => {
    const { queries } = await populated();
    const krug = (await queries.listWines({ region: 'Champagne' })).items[0];
    const detail = await queries.wineDetail(krug.wineVintageId);
    expect(detail.sales).toEqual([]);
    expect(detail.offers.map((o) => [o.price, o.sourceName])).toEqual([
      [240, 'Open Prices (Open Food Facts)'],
      [260, 'Open Prices (Open Food Facts)'],
    ]);
    const margaux = (await queries.listWines({ region: 'Bordeaux' })).items[0];
    const margauxDetail = await queries.wineDetail(margaux.wineVintageId);
    expect(margauxDetail.sales).toHaveLength(4);
    expect(margauxDetail.valuationHistory).toHaveLength(1);
    await expect(queries.wineDetail('00000000-0000-4000-8000-000000000000')).rejects.toThrow(/introuvable/);
    expect(await queries.auctions({ region: 'Champagne' })).toMatchObject({ items: [], total: 0 });
    expect((await queries.auctions({ pageSize: 3 })).items).toHaveLength(3);
    expect(await queries.syncRuns({ sourceId: 'open-prices' })).toMatchObject([{ status: 'succes', itemsInserted: 2, rejectionReasons: { prix_inferieur_seuil: 1 } }]);
  });

  it('similarité trigramme alignée sur pg_trgm', () => {
    expect(trigramSimilarity('chateau margaux', 'chateau margaux')).toBe(1);
    expect(trigramSimilarity('chateau margaux', 'chateau margau')).toBeGreaterThan(0.6);
    expect(trigramSimilarity('chateau margaux', 'krug')).toBe(0);
  });
});

describe('services : mode de stockage', () => {
  it('sans Supabase : mémoire pré-remplie, synchronisation autorisée, lecture non vide', async () => {
    const services = createMarketDataServices({ databaseConfigured: () => false, connectors: [] });
    expect(services.mode).toBe('memoire');
    expect(services.store).toBeInstanceOf(MemoryMarketStore);
    const overview = await services.query.overview();
    expect(overview).toMatchObject({ databaseConfigured: false, storage: 'memoire', totals: { wines: REFERENTIEL_WINES.length } });
    expect(await services.sync.runDue()).toEqual([]);
  });

  it('MARKET_MEMORY_STORE=0 : réponses vides et synchronisations ignorées', async () => {
    vi.stubEnv('MARKET_MEMORY_STORE', '0');
    expect(marketStorageMode(() => false)).toBe('aucun');
    const services = createMarketDataServices({ databaseConfigured: () => false });
    expect(services.mode).toBe('aucun');
    expect(await services.query.overview()).toMatchObject({ storage: 'aucun', totals: { wines: 0 } });
    expect((await services.sync.runDue()).every((r) => r.status === 'ignore')).toBe(true);
  });

  it('Supabase configuré : mode supabase', () => {
    expect(marketStorageMode(() => true)).toBe('supabase');
  });

  it('mémoire : la fiche marché (estimation explicable) suit l’horloge injectée, comme la synchronisation', async () => {
    const at = new Date('2031-05-04T08:00:00Z');
    const services = createMarketDataServices({ databaseConfigured: () => false, connectors: [], now: () => at });
    const store = services.store as MemoryMarketStore;
    const vintageId = await store.ensureVintage(store.wines[0].wineId, '2015');
    expect((await services.query.wineDetail(vintageId)).explainableEstimate.computedAt).toBe(at.toISOString());
  });
});

describe('synchronisation automatique', () => {
  const services = (results: SyncRunSummary[] = []) => {
    const runDue = vi.fn(async () => results);
    return { mode: 'memoire' as const, sync: { runDue }, runDue };
  };

  it('jamais pendant les tests ni pendant `next build`', () => {
    expect(autoSyncBlockedReason()).toBe('tests');
    const s = services();
    expect(startMarketAutoSync(s, { origin: 'nest', log: () => {} })).toBe(false);
    vi.stubEnv('VITEST', '');
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('NEXT_PHASE', 'phase-production-build');
    expect(autoSyncBlockedReason()).toBe('build');
    expect(startMarketAutoSync(s, { origin: 'next', log: () => {} })).toBe(false);
    expect(s.runDue).not.toHaveBeenCalled();
  });

  it('intervalle : 60 min en mémoire et en dev, désactivée en production avec Supabase, 0 = arrêt', () => {
    vi.stubEnv('NODE_ENV', 'development');
    expect(autoSyncIntervalMinutes('memoire')).toBe(60);
    expect(autoSyncIntervalMinutes('supabase')).toBe(60);
    expect(autoSyncIntervalMinutes('aucun')).toBe(0);
    vi.stubEnv('NODE_ENV', 'production');
    expect(autoSyncIntervalMinutes('supabase')).toBe(0);
    expect(autoSyncIntervalMinutes('memoire')).toBe(60);
    vi.stubEnv('MARKET_AUTO_SYNC_MINUTES', '15');
    expect(autoSyncIntervalMinutes('supabase')).toBe(15);
    vi.stubEnv('MARKET_AUTO_SYNC_MINUTES', '0');
    expect(autoSyncIntervalMinutes('memoire')).toBe(0);
  });

  it('une seule programmation par processus, première passe différée puis périodique, sans chevauchement', async () => {
    vi.useFakeTimers();
    vi.stubEnv('VITEST', '');
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('MARKET_AUTO_SYNC_MINUTES', '10');
    const s = services([{ id: '1', sourceId: 'open-prices', status: 'succes', startedAt: '', finishedAt: '', itemsFetched: 3, itemsInserted: 2, itemsUpdated: 0, itemsRejected: 1, rejectionReasons: {}, error: null, steps: [] }]);
    const log = vi.fn();
    expect(startMarketAutoSync(s, { origin: 'nest', delayMs: 1_000, log })).toBe(true);
    expect(startMarketAutoSync(s, { origin: 'next', log })).toBe(false);
    expect(s.runDue).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(s.runDue).toHaveBeenCalledTimes(1);
    expect(s.runDue).toHaveBeenCalledWith({ triggeredBy: 'cron', budgetMs: 240_000 });
    await lastAutoSyncRun();
    expect(log.mock.calls.at(-1)?.[0]).toContain('open-prices succes (+2');
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(s.runDue).toHaveBeenCalledTimes(2);
    stopMarketAutoSync();
    await vi.advanceTimersByTimeAsync(60 * 60_000);
    expect(s.runDue).toHaveBeenCalledTimes(2);
  });

  it('première passe attendue par une valorisation : lancée sans délai, une seule fois (#193)', async () => {
    vi.useFakeTimers();
    vi.stubEnv('VITEST', '');
    vi.stubEnv('NODE_ENV', 'production');
    expect(firstAutoSyncRun()).toBeNull();
    const s = services();
    expect(startMarketAutoSync(s, { origin: 'next', log: () => {} })).toBe(true);
    const first = firstAutoSyncRun();
    expect(s.runDue).toHaveBeenCalledTimes(1);
    expect(firstAutoSyncRun()).toBe(first);
    await expect(first).resolves.toEqual([]);
    // La minuterie de la première passe est annulée : pas de seconde passe immédiate.
    await vi.advanceTimersByTimeAsync(10_000);
    expect(s.runDue).toHaveBeenCalledTimes(1);
    expect(firstAutoSyncRun()).toBe(first);
    stopMarketAutoSync();
    expect(firstAutoSyncRun()).toBeNull();
  });

  it('mode « aucun » ou intervalle nul : rien n’est programmé', () => {
    vi.stubEnv('VITEST', '');
    vi.stubEnv('NODE_ENV', 'development');
    expect(startMarketAutoSync({ mode: 'aucun', sync: { runDue: vi.fn() } }, { origin: 'nest', log: () => {} })).toBe(false);
    vi.stubEnv('MARKET_AUTO_SYNC_MINUTES', '0');
    expect(startMarketAutoSync(services(), { origin: 'nest', log: () => {} })).toBe(false);
  });
});
