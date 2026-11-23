import { FAITS_PUBLICS_SOURCE_ID, FaitsPublicsConnector, fxSeriesWindows } from '../market-data/connectors/faits-publics.connector';
import { REALIZED_KINDS } from '../market-data/contract';
import { createMarketDataServices } from '../market-data/create-services';
import { FAITS_PUBLICS, FAITS_PUBLICS_VERSION, type FaitPublic } from '../market-data/faits-publics.data';
import type { MemoryMarketStore } from '../market-data/memory-store';
import type { SummaryObservation } from '../market-data/store';
import { coteLotOf } from '../market-data/summary';
import type { FetchLike } from '../market-data/types';
import type { BacktestLot } from './backtest';

/**
 * Données du backtest (#70) : le jeu « faits publics » passé par le pipeline
 * réel (connecteur, gabarit d'import, change BCE du jour de la vente,
 * équivalent 75 cl, appariement au référentiel) sur le stockage en mémoire,
 * avec les taux BCE d'un instantané versionné : aucun appel réseau.
 */

/** Instantané des taux BCE (docs/demo/donnees/taux-bce-backtest-*.json). */
export interface FxSeriesSnapshot {
  source: string;
  licence: string;
  documentation: string;
  capturedAt: string;
  /** Requêtes Frankfurter effectuées à la capture (une par année civile). */
  requests: string[];
  /** Taux par jour ouvré : 1 EUR = x devise. */
  rates: Record<string, Record<string, number>>;
}

/** Plages de taux nécessaires au jeu (mêmes requêtes que le connecteur). */
export function backtestFxWindows(rows: readonly FaitPublic[] = FAITS_PUBLICS) {
  return fxSeriesWindows(rows.map((row) => ({ currency: row.currency, observedAt: `${row.observed_at}T00:00:00.000Z` })));
}

/** Frankfurter rejoué depuis l'instantané : séries `/{début}..{fin}`, toute autre requête échoue. */
export function snapshotFetch(snapshot: FxSeriesSnapshot): FetchLike {
  return async (url: string) => {
    const match = url.match(/\/(\d{4}-\d{2}-\d{2})\.\.(\d{4}-\d{2}-\d{2})\?base=EUR&symbols=([A-Z,]+)/);
    if (!match) return new Response('{"message":"hors instantané"}', { status: 503 });
    const [, start, end, symbols] = match;
    const wanted = symbols.split(',');
    const rates: Record<string, Record<string, number>> = {};
    for (const day of Object.keys(snapshot.rates).sort()) {
      if (day < start || day > end) continue;
      const row = Object.fromEntries(wanted.filter((code) => typeof snapshot.rates[day][code] === 'number').map((code) => [code, snapshot.rates[day][code]]));
      if (Object.keys(row).length) rates[day] = row;
    }
    return new Response(JSON.stringify({ amount: 1, base: 'EUR', start_date: start, end_date: end, rates }), { status: 200 });
  };
}

export interface BacktestData {
  lots: BacktestLot[];
  /** Lignes du jeu, observations écrites, lignes refusées par le pipeline (motifs). */
  rows: number;
  stored: number;
  rejected: Record<string, number>;
  version: string;
}

/** Lots vendus du jeu « faits publics », convertis par le pipeline réel avec les taux de l'instantané. */
export async function loadFaitsPublicsLots(snapshot: FxSeriesSnapshot, rows: readonly FaitPublic[] = FAITS_PUBLICS): Promise<BacktestData> {
  const now = new Date(`${FAITS_PUBLICS_VERSION}T12:00:00Z`);
  const fetch = snapshotFetch(snapshot);
  const services = createMarketDataServices({
    databaseConfigured: () => false,
    mode: 'memoire',
    connectors: [new FaitsPublicsConnector(rows, FAITS_PUBLICS_VERSION)],
    fetch,
    sleep: async () => {},
    now: () => now,
  });
  const [run] = await services.sync.run(FAITS_PUBLICS_SOURCE_ID);
  const store = services.store as MemoryMarketStore;
  const realized = new Set<string>(REALIZED_KINDS);
  const vintageOf = new Map<string, { label: string; country: string | null; wineType: string | null; region: string | null }>();
  for (const wine of store.wines) {
    for (const vintage of wine.vintages) {
      vintageOf.set(vintage.id, { label: `${wine.name} ${vintage.vintage}`, country: wine.country ?? null, wineType: wine.wineType ?? null, region: wine.region ?? null });
    }
  }
  const observations = await store.loadObservations([...vintageOf.keys()]);
  const lots = observations
    .filter((o: SummaryObservation) => realized.has(o.kind))
    .map((o): BacktestLot => {
      const wine = vintageOf.get(o.wineVintageId)!;
      return { ...coteLotOf(o), id: o.externalRef ?? o.id, vintageKey: wine.label, label: wine.label, wineCountry: wine.country, wineType: wine.wineType, region: wine.region };
    })
    .sort((a, b) => a.vintageKey.localeCompare(b.vintageKey) || a.observedAt.localeCompare(b.observedAt) || a.id.localeCompare(b.id));
  return { lots, rows: rows.length, stored: store.observations.length, rejected: run?.rejectionReasons ?? {}, version: FAITS_PUBLICS_VERSION };
}
