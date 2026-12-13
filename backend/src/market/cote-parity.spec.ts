import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
// Script de tri du jeu « faits publics » : même calcul que le moteur (cote.ts).
import { quotedVintages, renderRemovedCotes } from '../../../scripts/faits-publics/regles.mjs';
import { createMarketDataServices } from '../market-data/create-services';
import { FAITS_PUBLICS, FAITS_PUBLICS_VERSION } from '../market-data/faits-publics.data';
import type { MemoryMarketStore } from '../market-data/memory-store';
import {
  connecteurAvecVentesFictives,
  JEU_AVEC_VENTES_FICTIVES,
  jourFictif,
  VENTES_FICTIVES,
  VERSION_DE_REFERENCE,
} from '../market-data/testing/faits-publics-fictifs';
import { COTE_LOOKBACK_DAYS } from './cote';
import { MarketValuationService } from './market-valuation.service';
import { MemoryObservationsSource } from './sources/memory-observations.source';

/**
 * Parité du calcul unique de la cote (#194) sur les données réelles du jeu
 * « faits publics » : la cave (moteur de valorisation), la synthèse de marché
 * (page Marché), la fiche marché (estimation explicable) et le décompte du
 * script de tri donnent la même cote pour chaque vin × millésime.
 *
 * Depuis le retrait de Waddington's (fiche « à demander », revue de #225), le
 * jeu réel ne publie plus aucune cote : la parité est vérifiée sur le jeu réel
 * complété de ventes fictives (`testing/faits-publics-fictifs.ts`), qui
 * donnent des cotes et des cas limites (une vente de 5 lots). Leurs dates
 * suivent la version du jeu (`jourFictif`) : une veille qui avance la version
 * ne les fait pas sortir de la fenêtre de 36 mois.
 */

const DAY = 86_400_000;
const NOW = new Date(`${FAITS_PUBLICS_VERSION}T12:00:00Z`);
const ROOT = join(__dirname, '../../..');
const REMOVED_DOC = join(ROOT, 'docs/demo/cotes-retirees-194.md');
/** Taux fictifs stables (1 EUR = x devise) : la parité ne dépend pas du change. */
const FAKE_RATES: Record<string, number> = {
  USD: 1.1, GBP: 0.85, CHF: 0.95, HKD: 8.6, SGD: 1.45, JPY: 160, AUD: 1.65, CAD: 1.5, CNY: 7.8, SEK: 11.4, NOK: 11.7, DKK: 7.46, NZD: 1.8, KRW: 1480, ZAR: 20,
};

async function fakeFrankfurter(url: string): Promise<Response> {
  const match = url.match(/\/(\d{4}-\d{2}-\d{2})\.\.(\d{4}-\d{2}-\d{2})\?base=EUR&symbols=([A-Z,]+)/);
  if (!match) return new Response('{"message":"indisponible"}', { status: 503 });
  const [, start, end, symbols] = match;
  const rates: Record<string, Record<string, number>> = {};
  for (let t = Date.parse(`${start}T00:00:00Z`); t <= Date.parse(`${end}T00:00:00Z`); t += DAY) {
    const day = new Date(t);
    if (day.getUTCDay() === 0 || day.getUTCDay() === 6) continue;
    rates[day.toISOString().slice(0, 10)] = Object.fromEntries(symbols.split(',').map((code) => [code, FAKE_RATES[code]]));
  }
  return new Response(JSON.stringify({ amount: 1, base: 'EUR', start_date: start, end_date: end, rates }), { status: 200 });
}

async function setup() {
  const services = createMarketDataServices({
    databaseConfigured: () => false,
    connectors: [connecteurAvecVentesFictives()],
    fetch: fakeFrankfurter,
    sleep: async () => {},
    now: () => NOW,
  });
  const [run] = await services.sync.runDue();
  expect(run).toMatchObject({ sourceId: 'faits-publics', status: 'succes', itemsRejected: 0 });
  return services;
}

describe('cote unique : parité cave / synthèse / fiche marché / script de tri (données réelles et ventes fictives)', () => {
  // Horloge figée à NOW : sans elle, les lectures de l'horloge murale (fiche, moteur sans `asOf`)
  // font sortir les ventes fictives de la fenêtre de 36 mois et le test casse à date fixe.
  beforeEach(() => {
    vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('même base, même fourchette et mêmes ventes distinctes pour chaque vin × millésime du jeu', async () => {
    const services = await setup();
    const store = services.store as MemoryMarketStore;
    const engine = new MarketValuationService([new MemoryObservationsSource(() => services, () => NOW.getTime())]);
    const withSales = new Set(store.observations.map((o) => o.wine_vintage_id));
    const quotedBySummary: string[] = [];
    const mismatches: string[] = [];
    let checked = 0;
    for (const wine of store.wines) {
      for (const vintage of wine.vintages) {
        if (!withSales.has(vintage.id)) continue;
        checked += 1;
        const label = `${wine.name} ${vintage.vintage}`;
        const summary = store.summaries.get(vintage.id)!;
        const sheet = (await services.query.wineDetail(vintage.id)).explainableEstimate;
        const cellar = await engine.estimate({ nom: wine.name, millesime: vintage.vintage }, { asOf: NOW });
        const quoted = summary.basis === 'ventes-comparables';
        if (quoted) quotedBySummary.push(label);
        const views = {
          synthese: [summary.basis, summary.estimate_low, summary.estimate_mid, summary.estimate_high, summary.comparables_count],
          fiche: [sheet.basis === 'ventes-conclues' ? 'ventes-comparables' : 'donnees-insuffisantes', quoted ? sheet.low : null, quoted ? sheet.mid : null, quoted ? sheet.high : null, sheet.salesCount],
          // La cave arrondit à l'euro (puis applique l'état, neutre ici).
          cave: [cellar.basis, cellar.estimatedLow, cellar.estimatedMid, cellar.estimatedHigh, cellar.stats.comparablesCount],
        };
        const rounded = views.synthese.map((v, i) => (i >= 1 && i <= 3 && typeof v === 'number' ? Math.round(v) : v));
        if (JSON.stringify(views.fiche) !== JSON.stringify(views.synthese)) mismatches.push(`${label} fiche ${JSON.stringify(views.fiche)} ≠ synthèse ${JSON.stringify(views.synthese)}`);
        if (JSON.stringify(views.cave) !== JSON.stringify(rounded)) mismatches.push(`${label} cave ${JSON.stringify(views.cave)} ≠ synthèse ${JSON.stringify(rounded)}`);
        if (quoted && sheet.confidence.score !== cellar.marketConfidence.score) mismatches.push(`${label} confiance fiche ${sheet.confidence.score} ≠ cave ${cellar.marketConfidence.score}`);
      }
    }
    expect(mismatches).toEqual([]);
    // Tous les couples vin × millésime sont comparés (faits réels du jeu, plus les ventes fictives).
    expect(checked).toBeGreaterThan(700);

    // Le script de tri (`regles.mjs`) compte les mêmes cotes que la synthèse.
    const byScript = (quotedVintages(JEU_AVEC_VENTES_FICTIVES, FAITS_PUBLICS_VERSION) as [string, number, number][]).map(([key]) => key);
    expect([...byScript].sort()).toEqual([...quotedBySummary].sort());
    // Les cotes fictives (ventes de `faits-publics-fictifs.ts`) sont toujours là, en plus des cotes réelles : à elles
    // seules, les ventes fictives cotent exactement ces 4 couples (dates relatives à la version, donc quelle qu'elle soit).
    const fictiveOnly = ['Dominus 2013', 'Louis Roederer Cristal Rosé 2012', 'Sassicaia 2016', 'Sassicaia 2020'];
    expect((quotedVintages(VENTES_FICTIVES, FAITS_PUBLICS_VERSION) as [string][]).map(([key]) => key).sort()).toEqual(fictiveOnly);
    for (const key of fictiveOnly) expect(byScript).toContain(key);
    // Jeu réel seul : les cotes de la version courante du jeu, aucune des fictives.
    const real = (quotedVintages(FAITS_PUBLICS, FAITS_PUBLICS_VERSION) as [string, number, number][]).map(([key]) => key);
    expect(real.length).toBeGreaterThanOrEqual(40);
    expect(real).toContain('Vega Sicilia Único 2010');
    expect(real).not.toContain('Dominus 2013');
    // Les ventes fictives ne retirent aucune cote réelle et n'en ajoutent que sur leurs propres couples : les 4 ci-dessus,
    // plus ceux où des ventes réelles complètent les fictives (Dom Pérignon P2 2002 au relevé du 2026-12-12). Ce
    // complément dépend de l'âge des ventes réelles : il n'est pas figé ici, sans quoi le test casserait à date fixe.
    const withFictiveSales = new Set(VENTES_FICTIVES.map((vente) => `${vente.wine_name} ${vente.vintage}`));
    const added = byScript.filter((key) => !real.includes(key));
    expect(byScript).toEqual(expect.arrayContaining(real));
    expect(added.filter((key) => !withFictiveSales.has(key))).toEqual([]);
    // Vega Sicilia Único 2009 : 3 ventes réelles (+ 2 fictives), donc coté dans les deux jeux.
    expect(byScript).toContain('Vega Sicilia Único 2009');
    expect(real).toContain('Vega Sicilia Único 2009');
  }, 30_000); // ~0,4 s en local, ~2,6 s sur les runners GitHub avec plus de 700 couples : marge large.

  it('plusieurs lots d’une seule vente : « données insuffisantes » partout (Louis Roederer Cristal 2012, 5 lots d’une vente fictive)', async () => {
    const services = await setup();
    const store = services.store as MemoryMarketStore;
    const wine = store.wines.find((w) => w.name === 'Louis Roederer Cristal')!;
    const vintage = wine.vintages.find((v) => v.vintage === '2012')!;
    expect(store.observations.filter((o) => o.wine_vintage_id === vintage.id && o.kind !== 'prix_marchand')).toHaveLength(5);
    expect(store.summaries.get(vintage.id)).toMatchObject({ basis: 'donnees-insuffisantes', estimate_mid: null, comparables_count: 1 });
    expect(store.summaries.get(vintage.id)!.insufficient_reason).toContain("5 lots vendus d'une seule vente");
    const sheet = (await services.query.wineDetail(vintage.id)).explainableEstimate;
    expect(sheet).toMatchObject({ salesCount: 1, mid: null });
    expect(sheet.basis).not.toBe('ventes-conclues');
    const cellar = await new MarketValuationService([new MemoryObservationsSource(() => services, () => NOW.getTime())]).estimate(
      { nom: 'Louis Roederer Cristal', millesime: '2012' },
      { asOf: NOW },
    );
    expect(cellar).toMatchObject({ basis: 'donnees-insuffisantes', estimatedMid: null });
    expect((quotedVintages(JEU_AVEC_VENTES_FICTIVES, FAITS_PUBLICS_VERSION) as [string][]).map(([key]) => key)).not.toContain('Louis Roederer Cristal 2012');
  });

  it('les ventes fictives gardent leur âge quand la version du jeu avance : toutes dans la fenêtre de 36 mois, aucune dans le futur', () => {
    expect(jourFictif(VERSION_DE_REFERENCE)).toBe(FAITS_PUBLICS_VERSION);
    const version = Date.parse(`${FAITS_PUBLICS_VERSION}T00:00:00Z`);
    for (const vente of VENTES_FICTIVES) {
      const age = (version - Date.parse(`${vente.observed_at}T00:00:00Z`)) / DAY;
      expect(age, `${vente.wine_name} ${vente.vintage} du ${vente.observed_at}`).toBeGreaterThan(0);
      expect(age, `${vente.wine_name} ${vente.vintage} du ${vente.observed_at}`).toBeLessThan(COTE_LOOKBACK_DAYS);
    }
  });

  it('la liste versionnée des cotes retirées (docs/demo/cotes-retirees-194.md) correspond au jeu et à la règle', () => {
    const rendered = renderRemovedCotes(FAITS_PUBLICS, FAITS_PUBLICS_VERSION) as string;
    if (process.env.MAJ_RAPPORTS === '1') writeFileSync(REMOVED_DOC, rendered);
    expect(existsSync(REMOVED_DOC)).toBe(true);
    // En cas d'écart : `MAJ_RAPPORTS=1 npx vitest run backend/src/market/cote-parity.spec.ts`, puis versionner.
    expect(readFileSync(REMOVED_DOC, 'utf8')).toBe(rendered);
    expect(renderRemovedCotes([...FAITS_PUBLICS].reverse(), FAITS_PUBLICS_VERSION)).toBe(rendered);
  });
});
