import { afterEach, describe, expect, it, vi } from 'vitest';
import { FaitsPublicsConnector } from './connectors/faits-publics.connector';
import { FrankfurterClient } from './connectors/frankfurter.connector';
import { FAITS_PUBLICS, FAITS_PUBLICS_VERSION, type FaitPublic } from './faits-publics.data';
import { MarketIngestionService } from './ingestion.service';
import { MarketSummaryService } from './market-summary.service';
import { DEFAULT_SYNC_BUDGET_MS, MarketSyncService } from './market-sync.service';
import { vintageKey } from './store';
import { SupabaseMarketStore } from './supabase-store';
import { seedMarketReferentiel, simulatedSupabase, type SimulatedRequest } from './testing/supabase-simulee';
import type { MarketConnector } from './types';

/**
 * Budget de la synchronisation `faits-publics` (cron Vercel : 60 s, budget
 * 50 s) mesuré sur le VRAI stockage Supabase (`SupabaseMarketStore`) branché
 * sur une base simulée qui compte les allers-retours. L'horloge est simulée :
 * chaque requête avance le temps de la latence choisie (30 à 80 ms en
 * production), chaque appel Frankfurter de 200 ms.
 *
 * Avant correction (jeu de 1 190 lignes, base de production à 167
 * observations) : 1 517 requêtes, dont 1 371 pour les millésimes (lecture +
 * création ligne à ligne) et 83 pour les taux → 46 à 121 s : coupé à 60 s.
 *
 * Aucun compte de lignes écrit en dur : le jeu grandit chaque mois (veille
 * `.github/workflows/veille-bouteilles.yml`), les attentes se déduisent de
 * `FAITS_PUBLICS.length`.
 */

const DAY = 86_400_000;
const HOUR = 3_600_000;
/** Heure du passage coupé en production (2026-12-01). */
const START = new Date('2026-12-01T05:59:19Z');

/** Lignes supplémentaires (veille suivante, ~400) : mêmes pages sources, références nouvelles, une sur deux sur un autre millésime. */
function nextWatchRows(count: number): FaitPublic[] {
  const rows: FaitPublic[] = [];
  for (let i = 0; rows.length < count; i += 7) {
    const row = FAITS_PUBLICS[i % FAITS_PUBLICS.length];
    const n = rows.length;
    const vintage = n % 2 === 0 && row.vintage !== 'NV' ? String(Number(row.vintage) - 1) : row.vintage;
    rows.push({ ...row, vintage, lot_number: `${row.lot_number ?? 'lot'}-veille-${n}`, external_ref: `${row.external_ref}:veille-${n}` });
  }
  return rows;
}

/**
 * Frankfurter simulé : `ok` (séries rendues), `en-panne` (HTTP 503 à chaque
 * appel), `series-refusees-dates-lentes` (séries en HTTP 400, chaque date
 * rendue en 2 s).
 */
type FrankfurterMode = 'ok' | 'en-panne' | 'series-refusees-dates-lentes';

interface Scenario {
  /** Latence d'une requête PostgREST (ms). */
  latencyMs?: number;
  /** Latence supplémentaire par type de requête (« market_observations upsert »). */
  extraMs?: Record<string, number>;
}

function scenario(options: Scenario = {}) {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(START);
  let now = START;
  const latency = (request: SimulatedRequest) => (options.latencyMs ?? 50) + (options.extraMs?.[`${request.table} ${request.operation}`] ?? 0);
  const db = simulatedSupabase({ onRequest: (request) => vi.setSystemTime(Date.now() + latency(request)) });
  seedMarketReferentiel(db);

  let frankfurterCalls = 0;
  let historicalCalls = 0;
  let frankfurter: FrankfurterMode = 'ok';
  const fetchMock = vi.fn(async (url: string) => {
    frankfurterCalls += 1;
    if (!url.includes('..')) historicalCalls += 1;
    vi.setSystemTime(Date.now() + 200);
    if (frankfurter === 'en-panne') return new Response('{}', { status: 503 });
    const match = url.match(/\/(\d{4}-\d{2}-\d{2})\.\.(\d{4}-\d{2}-\d{2})\?base=EUR&symbols=([A-Z,]+)/);
    if (!match) {
      const single = url.match(/\/(\d{4}-\d{2}-\d{2})\?base=EUR&symbols=([A-Z,]+)/);
      if (frankfurter !== 'series-refusees-dates-lentes' || !single) return new Response('{}', { status: 503 });
      vi.setSystemTime(Date.now() + 2_000);
      return new Response(JSON.stringify({ base: 'EUR', date: single[1], rates: Object.fromEntries(single[2].split(',').map((code) => [code, 1.1])) }), { status: 200 });
    }
    if (frankfurter === 'series-refusees-dates-lentes') return new Response('{}', { status: 400 });
    const [, start, end, symbols] = match;
    const rates: Record<string, Record<string, number>> = {};
    for (let t = Date.parse(`${start}T00:00:00Z`); t <= Date.parse(`${end}T00:00:00Z`); t += DAY) {
      const day = new Date(t);
      if (day.getUTCDay() === 0 || day.getUTCDay() === 6) continue;
      rates[day.toISOString().slice(0, 10)] = Object.fromEntries(symbols.split(',').map((code) => [code, 1.1]));
    }
    return new Response(JSON.stringify({ base: 'EUR', rates }), { status: 200 });
  });

  // Attente entre deux tentatives HTTP : le temps simulé avance comme en production.
  const sleep = async (ms: number) => {
    vi.setSystemTime(Date.now() + ms);
  };
  const store = new SupabaseMarketStore(() => db.client);
  const sync = (rows: readonly FaitPublic[], extra: MarketConnector[] = []) =>
    new MarketSyncService(
      store,
      [...extra, new FaitsPublicsConnector(rows, FAITS_PUBLICS_VERSION)],
      new MarketIngestionService(store, new FrankfurterClient({ fetch: fetchMock, sleep })),
      new MarketSummaryService(store),
      { fetch: fetchMock, sleep, now: () => now, databaseConfigured: () => true },
    );
  /** Avance l'heure du passage suivant (cron du lendemain, relance administrateur). */
  const advance = (ms: number) => {
    now = new Date(Math.max(Date.now(), now.getTime()) + ms);
    vi.setSystemTime(now);
  };
  /** Requêtes et temps simulé d'un passage. */
  const measure = async <T>(run: () => Promise<T>) => {
    const before = db.requests.length;
    const calls = frankfurterCalls;
    const historical = historicalCalls;
    const start = Date.now();
    const result = await run();
    const requests = db.requests.slice(before);
    return { result, requests, http: frankfurterCalls - calls, historical: historicalCalls - historical, elapsedMs: Date.now() - start };
  };
  const setFrankfurter = (mode: FrankfurterMode) => {
    frankfurter = mode;
  };
  const observations = () => db.table('market_observations').filter((row) => row.source_id === 'faits-publics');
  const source = () => db.table('market_sources').find((row) => row.id === 'faits-publics')!;
  return { db, store, sync, advance, measure, observations, source, setFrankfurter };
}

const writes = (requests: SimulatedRequest[], tables?: string[]) =>
  requests.filter((r) => ['insert', 'upsert', 'update', 'delete'].includes(r.operation) && (!tables || tables.includes(r.table)));
const count = (requests: SimulatedRequest[], key: string) => requests.filter((r) => `${r.table} ${r.operation}` === key).length;
/** Production : 167 observations de l'ancien jeu déjà écrites. */
const PRODUCTION_ROWS = FAITS_PUBLICS.slice(0, 167);

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe('synchronisation faits-publics dans le budget du cron (base Supabase simulée)', () => {
  it('requêtes par ligne bornées : 1 190 puis 1 600 lignes en quelques dizaines de requêtes, par lots', async () => {
    const { sync, advance, measure } = scenario({ latencyMs: 80 });
    await sync(PRODUCTION_ROWS).runDue();
    advance(DAY);

    const first = await measure(() => sync(FAITS_PUBLICS).runDue());
    expect(first.result[0]).toMatchObject({ sourceId: 'faits-publics', status: 'succes', itemsInserted: FAITS_PUBLICS.length - PRODUCTION_ROWS.length, itemsRejected: 0 });
    // Avant : 1 517 requêtes (1,27 par ligne). Après : ~60, soit < 0,1 par ligne.
    expect(first.requests.length).toBeLessThan(90);
    expect(first.requests.length / FAITS_PUBLICS.length).toBeLessThan(0.08);
    // Par lots : millésimes créés en une requête pour 500 couples, taux lus par période, observations par 250.
    expect(count(first.requests, 'wine_vintages upsert')).toBeLessThanOrEqual(2);
    expect(count(first.requests, 'wine_vintages insert')).toBe(0);
    expect(count(first.requests, 'wine_vintages select')).toBeLessThanOrEqual(2);
    expect(count(first.requests, 'fx_rates select')).toBeLessThanOrEqual(12);
    expect(count(first.requests, 'market_observations upsert')).toBe(Math.ceil((FAITS_PUBLICS.length - PRODUCTION_ROWS.length) / 250));
    expect(count(first.requests, 'search_wines rpc')).toBe(0); // appariement exact, au référentiel en mémoire
    // 80 ms par requête et 200 ms par appel Frankfurter : bien sous le budget de 50 s.
    expect(first.elapsedMs).toBeLessThan(10_000);

    // Veille suivante : ~400 lignes de plus.
    advance(DAY);
    const grown = [...FAITS_PUBLICS, ...nextWatchRows(410)];
    const next = await measure(() => sync(grown).runDue());
    expect(next.result[0]).toMatchObject({ status: 'succes', itemsInserted: 410, itemsUpdated: 0, itemsRejected: 0 });
    expect(next.requests.length).toBeLessThan(90);
    expect(next.elapsedMs).toBeLessThan(10_000);
    // Délai du test (temps réel) : ~2 à 3,5 s seul, au-delà de 5 s quand toute la suite
    // tourne en parallèle. Le budget mesuré (`elapsedMs`, horloge simulée) reste vérifié ci-dessus.
  }, 30_000);

  it('passe du 2 décembre : le référentiel LWIN (~100 requêtes) puis 1 600 lignes tiennent dans 50 s à 80 ms par requête', async () => {
    const { sync, advance, measure, source } = scenario({ latencyMs: 80 });
    await sync(PRODUCTION_ROWS).runDue();
    advance(DAY);
    // Passage hebdomadaire `lwin` (LWIN_COUNTRIES=ES) : ~100 requêtes, phase « référentiel », avant les prix.
    const lwin: MarketConnector = {
      id: 'lwin',
      phase: 'referentiel',
      isConfigured: () => true,
      missingConfiguration: () => [],
      fetch: async () => {
        vi.setSystemTime(Date.now() + 100 * 80);
        return { itemsFetched: 0 };
      },
    };
    const pass = await measure(() => sync([...FAITS_PUBLICS, ...nextWatchRows(410)], [lwin]).runDue());
    expect(pass.result.map((r) => [r.sourceId, r.status])).toEqual([
      ['lwin', 'succes'],
      ['faits-publics', 'succes'],
    ]);
    expect(pass.elapsedMs).toBeLessThan(DEFAULT_SYNC_BUDGET_MS / 2);
    expect(source()).toMatchObject({ last_status: 'succes' });
  });

  it('second passage du même jeu : aucune écriture (empreintes identiques), le lendemain seules les synthèses sont recalculées', async () => {
    const { db, sync, advance, measure, observations } = scenario();
    await sync(FAITS_PUBLICS).runDue();
    expect(observations()).toHaveLength(FAITS_PUBLICS.length);
    expect(observations().every((row) => typeof (row.raw as { empreinte?: unknown }).empreinte === 'string')).toBe(true);

    // Relance administrateur dix minutes plus tard : tout est reconnu à l'identique.
    advance(10 * 60_000);
    const again = await measure(() => sync(FAITS_PUBLICS).run('faits-publics'));
    expect(again.result[0]).toMatchObject({ status: 'succes', itemsInserted: 0, itemsUpdated: 0, itemsRejected: 0 });
    expect(again.result[0].steps.find((step) => step.name === 'stockage')!.details).toMatchObject({ inchangees: FAITS_PUBLICS.length });
    // Seul le journal du passage est écrit (sync_runs, market_sources).
    expect(writes(again.requests).filter((r) => !['sync_runs', 'market_sources'].includes(r.table))).toEqual([]);
    expect(again.requests.length).toBeLessThan(40);

    // Cron du lendemain : aucune observation, aucun millésime, aucun taux réécrits ; les synthèses
    // (fenêtres de récence et de tendance) sont recalculées comme avant.
    advance(DAY);
    const dayBefore = Date.now();
    const nextDay = await measure(() => sync(FAITS_PUBLICS).runDue());
    expect(nextDay.result[0]).toMatchObject({ status: 'succes', itemsInserted: 0, itemsUpdated: 0 });
    expect(writes(nextDay.requests, ['market_observations', 'wine_vintages', 'fx_rates'])).toEqual([]);
    // Toutes les synthèses de la source sont refaites, pas seulement les 300 plus anciennes
    // (`MARKET_RECOMPUTE_STALE_LIMIT`) : comme quand chaque passage réécrivait tout.
    const vintages = new Set(observations().map((row) => row.wine_vintage_id));
    expect(vintages.size).toBeGreaterThan(300);
    const recomputed = db.table('wine_market_summary').filter((row) => vintages.has(row.wine_vintage_id) && Date.parse(String(row.computed_at)) >= dayBefore);
    expect(recomputed).toHaveLength(vintages.size);
    expect(observations()).toHaveLength(FAITS_PUBLICS.length);
  });

  it('budget trop court : le passage s\'arrête proprement en « partiel » (jamais « en_cours »), le suivant termine sans doublon', async () => {
    // Écriture lente (2,5 s par lot de 250) et budget de 9 s : le premier lot démarre vers 2,5 s
    // (marge jusqu'à 6 s si le jeu grandit), le second ne tient plus avant la réserve de 3 s.
    const { db, sync, advance, measure, observations, source } = scenario({ extraMs: { 'market_observations upsert': 2_500 } });
    const budgetMs = 9_000;
    const rest = FAITS_PUBLICS.length - 250;
    const cut = await measure(() => sync(FAITS_PUBLICS).runDue({ budgetMs }));
    const [partial] = cut.result;
    expect(partial).toMatchObject({ sourceId: 'faits-publics', status: 'partiel', itemsInserted: 250, itemsRejected: 0 });
    expect(partial.error).toBe(`Budget de temps atteint : ${rest} observation(s) reportée(s) au passage suivant`);
    expect(partial.steps.find((step) => step.name === 'stockage')).toMatchObject({ inCount: FAITS_PUBLICS.length, outCount: 250, details: { inserees: 250, reportees: rest } });
    // Clos avant l'échéance, journal à jour : rien ne reste « en_cours ».
    expect(cut.elapsedMs).toBeLessThan(budgetMs);
    expect(db.table('sync_runs').map((run) => run.status)).toEqual(['partiel']);
    expect(observations()).toHaveLength(250);
    // `last_sync_at` inchangé : la source reste due et reprend au passage suivant.
    expect(source()).toMatchObject({ last_status: 'partiel', last_sync_at: null, observations_count: 250 });

    advance(HOUR);
    const resumed = await measure(() => sync(FAITS_PUBLICS).runDue());
    expect(resumed.result[0]).toMatchObject({ status: 'succes', itemsInserted: rest, itemsUpdated: 0, error: null });
    expect(resumed.result[0].steps.find((step) => step.name === 'stockage')!.details).toMatchObject({ inserees: rest, inchangees: 250 });
    expect(observations()).toHaveLength(FAITS_PUBLICS.length);
    expect(new Set(observations().map((row) => row.dedup_key)).size).toBe(FAITS_PUBLICS.length);
    expect(db.table('sync_runs').map((run) => run.status)).toEqual(['partiel', 'succes']);
    expect(source()).toMatchObject({ last_status: 'succes', observations_count: FAITS_PUBLICS.length });
    expect(source().last_sync_at).not.toBeNull();
    // Les millésimes du passage coupé ont leur synthèse (recalcul rattrapé).
    const vintages = new Set(observations().map((row) => row.wine_vintage_id));
    const summaries = new Set(db.table('wine_market_summary').map((row) => row.wine_vintage_id));
    expect([...vintages].filter((id) => !summaries.has(id))).toEqual([]);
  });

  it('plus de marge au début de l\'écriture : tout est reporté, rien n\'est exclu du jeu', async () => {
    const { db, sync, observations, source } = scenario({ latencyMs: 50 });
    // Une observation hors du jeu (sinon exclue par la réconciliation) : intacte tant que le passage n'a pas abouti.
    db.table('market_observations').push({ id: 'ancienne', source_id: 'faits-publics', dedup_key: 'faits-publics:retiree', external_ref: 'retiree', wine_vintage_id: 'x', excluded: false, raw: {} });
    const before = db.requests.length;
    const [result] = await sync(FAITS_PUBLICS).runDue({ budgetMs: 5_100 });
    expect(result).toMatchObject({ status: 'partiel', itemsInserted: 0 });
    expect(result.error).toBe(`Budget de temps atteint : ${FAITS_PUBLICS.length} observation(s) reportée(s) au passage suivant`);
    // Reporté avant le rapprochement : ni millésime créé ni observation écrite.
    expect(writes(db.requests.slice(before), ['market_observations', 'wine_vintages'])).toEqual([]);
    expect(observations().find((row) => row.id === 'ancienne')).toMatchObject({ excluded: false });
    expect(source()).toMatchObject({ last_status: 'partiel', last_sync_at: null });
  });

  it('Frankfurter en panne : un seul repli date par date, passage clos dans le budget, lignes sans taux reprises le lendemain', async () => {
    const { sync, advance, measure, observations, source, setFrankfurter } = scenario({ latencyMs: 80 });
    await sync(PRODUCTION_ROWS).runDue();
    advance(DAY);
    setFrankfurter('en-panne');
    const down = await measure(() => sync(FAITS_PUBLICS).runDue());
    const [result] = down.result;
    // Avant : chaque date sans taux en base retentait Frankfurter (3 appels, ~2 s) sans échéance :
    // 12 dates, 36 appels, 42 s ici ; une dizaine de dates de plus et la fonction (60 s) est coupée,
    // passage laissé « en_cours » sans rien écrire. Après : 19 s.
    expect(down.historical).toBe(3);
    expect(down.elapsedMs).toBeLessThan(DEFAULT_SYNC_BUDGET_MS / 2);
    expect(result).toMatchObject({ sourceId: 'faits-publics', status: 'succes' });
    expect(result.error).toMatch(/repli date par date/);
    const missingRate = result.rejectionReasons.taux_change_indisponible;
    expect(missingRate).toBeGreaterThan(0);
    // Les lignes dont le taux est en base sont écrites, les autres seulement refusées (jamais exclues du jeu).
    expect(observations()).toHaveLength(FAITS_PUBLICS.length - missingRate);
    expect(observations().every((row) => row.excluded === false)).toBe(true);

    advance(DAY);
    setFrankfurter('ok');
    const [recovered] = (await measure(() => sync(FAITS_PUBLICS).runDue())).result;
    expect(recovered).toMatchObject({ status: 'succes', itemsInserted: missingRate, itemsRejected: 0 });
    expect(observations()).toHaveLength(FAITS_PUBLICS.length);
    expect(source()).toMatchObject({ last_status: 'succes', observations_count: FAITS_PUBLICS.length });
  });

  it('repli Frankfurter lent : borné par l\'échéance, passage « partiel » clos à temps et repris ensuite', async () => {
    const { sync, advance, measure, observations, source, setFrankfurter } = scenario();
    await sync(PRODUCTION_ROWS).runDue();
    advance(DAY);
    // Séries refusées, chaque date répond en 2 s : sans échéance, les dates sans taux en base
    // (une douzaine) dépasseraient à elles seules le budget de 15 s.
    setFrankfurter('series-refusees-dates-lentes');
    const lastSyncAt = source().last_sync_at;
    const budgetMs = 15_000;
    const slow = await measure(() => sync(FAITS_PUBLICS).runDue({ budgetMs }));
    const [result] = slow.result;
    expect(slow.elapsedMs).toBeLessThan(budgetMs);
    expect(result).toMatchObject({ sourceId: 'faits-publics', status: 'partiel' });
    expect(result.error).toMatch(/^Budget de temps atteint : \d+ observation\(s\) reportée\(s\) au passage suivant/);
    // `last_sync_at` inchangé : la source reste due.
    expect(source()).toMatchObject({ last_status: 'partiel', last_sync_at: lastSyncAt });

    advance(HOUR);
    setFrankfurter('ok');
    const [resumed] = (await measure(() => sync(FAITS_PUBLICS).runDue())).result;
    expect(resumed).toMatchObject({ status: 'succes', itemsRejected: 0 });
    expect(observations()).toHaveLength(FAITS_PUBLICS.length);
  });

  it('une synchronisation en cours de moins de 15 min bloque toujours la source', async () => {
    const { db, sync } = scenario();
    db.table('sync_runs').push({ id: 'en-cours', source_id: 'faits-publics', status: 'en_cours', triggered_by: 'cron', started_at: new Date(START.getTime() - 5 * 60_000).toISOString() });
    const [result] = await sync(FAITS_PUBLICS).runDue();
    expect(result).toMatchObject({ status: 'ignore', error: 'Synchronisation déjà en cours' });
    expect(db.table('market_observations')).toHaveLength(0);
  });
});

describe('SupabaseMarketStore : écritures et lectures par lots', () => {
  it('ensureVintages crée les couples nouveaux en une requête et relit ceux déjà en base', async () => {
    const { db, store } = scenario();
    const [first, second] = db.table('wines');
    db.table('wine_vintages').push({ id: 'deja-la', wine_id: first.id, vintage: '2015', lwin11: null });
    const before = db.requests.length;
    const ids = await store.ensureVintages([
      { wineId: String(first.id), vintage: '2015' },
      { wineId: String(first.id), vintage: '2016' },
      { wineId: String(second.id), vintage: 'NV' },
      { wineId: String(first.id), vintage: '2016' },
    ]);
    expect(ids.get(vintageKey(String(first.id), '2015'))).toBe('deja-la');
    expect(ids.size).toBe(3);
    expect(db.table('wine_vintages')).toHaveLength(3);
    // Une création par lot, une relecture pour le couple déjà présent.
    expect(db.requests.slice(before).map((r) => `${r.table} ${r.operation}`)).toEqual(['wine_vintages upsert', 'wine_vintages select']);
  });

  it('observationFingerprints : par source (pages) ou par clés, empreinte nulle pour une ligne écrite avant les empreintes', async () => {
    const { db, store } = scenario();
    db.table('market_observations').push(
      { id: 'a', source_id: 'faits-publics', dedup_key: 'faits-publics:a', raw: { empreinte: 'e1' } },
      { id: 'b', source_id: 'faits-publics', dedup_key: 'faits-publics:b', raw: {} },
      { id: 'c', source_id: 'christies', dedup_key: 'christies:c', raw: { empreinte: 'e3' } },
    );
    expect(await store.observationFingerprints('faits-publics')).toEqual(new Map([['faits-publics:a', 'e1'], ['faits-publics:b', null]]));
    expect(await store.observationFingerprints('christies', ['christies:c', 'christies:absente'])).toEqual(new Map([['christies:c', 'e3']]));
  });
});
