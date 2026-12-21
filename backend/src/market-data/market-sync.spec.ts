import { afterEach, describe, expect, it, vi } from 'vitest';
import { isImportableSource, MANUAL_IMPORT_SOURCE_ID } from './contract';
import { FrankfurterClient } from './connectors/frankfurter.connector';
import { createConnectors } from './connectors';
import { LwinConnector } from './connectors/lwin.connector';
import { authorizeCron } from './cron-auth';
import { MarketIngestionService } from './ingestion.service';
import { MarketSummaryService } from './market-summary.service';
import { MarketSyncService } from './market-sync.service';
import { SOURCE_REGISTRY } from './registry';
import { MemoryMarketStore } from './testing/memory-store';
import type { ConnectorOutput, MarketConnector, SyncContext } from './types';

const NOW = new Date('2026-10-18T05:00:00Z');

class FakeConnector implements MarketConnector {
  calls = 0;
  constructor(
    readonly id: string,
    readonly phase: MarketConnector['phase'],
    private readonly output: (ctx: SyncContext) => Promise<ConnectorOutput>,
    private readonly configured = true,
  ) {}
  isConfigured() {
    return this.configured;
  }
  missingConfiguration() {
    return this.configured ? [] : ['FAKE_KEY'];
  }
  async fetch(ctx: SyncContext) {
    this.calls += 1;
    return this.output(ctx);
  }
}

function setup(connectors: MarketConnector[]) {
  const store = new MemoryMarketStore();
  const wine = store.addWine({ name: 'Château Margaux', producer: 'Château Margaux', vintages: ['2015'] });
  const fetchMock = vi.fn(async () => new Response('{}', { status: 500 }));
  const ingestion = new MarketIngestionService(store, new FrankfurterClient({ fetch: fetchMock, sleep: async () => {} }));
  const sync = new MarketSyncService(store, connectors, ingestion, new MarketSummaryService(store), {
    fetch: fetchMock,
    sleep: async () => {},
    now: () => NOW,
    databaseConfigured: () => true,
  });
  return { store, wine, sync, fetchMock };
}

// Trois ventes distinctes (#194) : une vacation par date.
const SALE_DAYS: Record<string, string> = { a: '2026-09-01', b: '2026-08-15', c: '2026-08-01', d: '2026-09-01' };
const sale = (price: number, ref: string) => ({
  wineName: 'Château Margaux',
  vintage: '2015',
  kind: 'enchere_frais_inclus' as const,
  price,
  currency: 'EUR',
  observedAt: `${SALE_DAYS[ref] ?? '2026-09-01'}T00:00:00Z`,
  externalRef: ref,
  license: 'test',
});

afterEach(() => vi.unstubAllEnvs());

describe('MarketSyncService', () => {
  it('sans base : statuts « ignore » sans aucun appel réseau', async () => {
    const fetchMock = vi.fn();
    const store = new MemoryMarketStore();
    const sync = new MarketSyncService(store, createConnectors(), new MarketIngestionService(store), new MarketSummaryService(store), {
      fetch: fetchMock,
      databaseConfigured: () => false,
    });
    const results = await sync.runDue();
    expect(results.every((r) => r.status === 'ignore')).toBe(true);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('sources non configurées → « ignore » sans réseau ni ligne de journal', async () => {
    for (const name of ['LWIN_CSV_URL', 'GLOBAL_WINE_SCORE_TOKEN', 'WINE_SEARCHER_API_KEY', 'LIVEX_CLIENT_KEY', 'EBAY_CLIENT_ID', 'SOTHEBYS_FEED_URL']) vi.stubEnv(name, '');
    const { store, sync, fetchMock } = setup(
      createConnectors().filter((c) => !['frankfurter-bce', 'wikidata', 'open-prices', 'faits-publics', 'prestige-bottles'].includes(c.id)),
    );
    const results = await sync.runDue();
    expect(results.length).toBeGreaterThan(5);
    expect(results.every((r) => r.status === 'ignore' && r.error?.startsWith('Non configurée'))).toBe(true);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(store.runs).toHaveLength(0);
    expect(store.sources.find((s) => s.id === 'liv-ex')).toMatchObject({ lastStatus: 'ignore', lastError: 'Non configurée : LIVEX_CLIENT_KEY, LIVEX_CLIENT_SECRET', lastSyncAt: null });
  });

  it('exécute les sources dues dans l\'ordre des phases, journalise et recalcule les synthèses', async () => {
    const order: string[] = [];
    const prices = new FakeConnector('christies', 'prix', async () => {
      order.push('christies');
      return { itemsFetched: 4, observations: [sale(900, 'a'), sale(920, 'b'), sale(940, 'c'), sale(20, 'd')] };
    });
    const fx = new FakeConnector('frankfurter-bce', 'change', async () => {
      order.push('fx');
      return { itemsFetched: 1, fxRates: [{ currency: 'USD', date: '2026-10-16', ratePerEur: 1.1, source: 'test' }] };
    });
    const { store, wine, sync } = setup([prices, fx]);
    const results = await sync.runDue();
    expect(order).toEqual(['fx', 'christies']);
    expect(results.map((r) => [r.sourceId, r.status, r.itemsInserted, r.itemsRejected])).toEqual([
      ['frankfurter-bce', 'succes', 0, 0],
      ['christies', 'succes', 3, 1],
    ]);
    expect(results[1].rejectionReasons).toEqual({ prix_inferieur_seuil: 1 });
    expect(store.runs.map((r) => r.status)).toEqual(['succes', 'succes']);
    expect(store.sources.find((s) => s.id === 'christies')).toMatchObject({ lastStatus: 'succes', lastSyncAt: NOW.toISOString(), observationsCount: 3 });
    expect(store.summaries.get(wine.vintages[0].id)).toMatchObject({ basis: 'ventes-comparables', estimate_mid: 920 });
    expect(store.indexRefreshes).toBe(1);

    // Passe suivante : intervalle non écoulé → rien à faire.
    expect(await sync.runDue()).toEqual([]);
    expect(prices.calls).toBe(1);
  });

  it('ignore une source déjà en cours et marque « echec » une exécution interrompue', async () => {
    const connector = new FakeConnector('acker', 'prix', async () => ({ itemsFetched: 0 }));
    const { store, sync } = setup([connector]);
    store.runs.push({ id: 'old', sourceId: 'acker', triggeredBy: 'cron', startedAt: new Date(NOW.getTime() - 60 * 60_000).toISOString(), status: 'en_cours' });
    store.runs.push({ id: 'recent', sourceId: 'acker', triggeredBy: 'cron', startedAt: new Date(NOW.getTime() - 5 * 60_000).toISOString(), status: 'en_cours' });
    const [result] = await sync.runDue();
    expect(result).toMatchObject({ status: 'ignore', error: 'Synchronisation déjà en cours' });
    expect(connector.calls).toBe(0);
    expect(store.runs.find((r) => r.id === 'old')!.status).toBe('echec');
  });

  it('erreur de connecteur → « echec » journalisé sans secret', async () => {
    const connector = new FakeConnector('zachys', 'prix', async () => {
      throw new Error('HTTP 401 avec Bearer abc.def');
    });
    const { store, sync } = setup([connector]);
    const [result] = await sync.runDue();
    expect(result).toMatchObject({ status: 'echec', error: 'HTTP 401 avec Bearer ***' });
    expect(store.sources.find((s) => s.id === 'zachys')!.lastError).toBe('HTTP 401 avec Bearer ***');
  });

  it('respecte le budget de temps (aucune source démarrée sans marge)', async () => {
    const connector = new FakeConnector('bonhams', 'prix', async () => ({ itemsFetched: 0 }));
    const { sync } = setup([connector]);
    expect(await sync.runDue({ budgetMs: 1_000 })).toEqual([]);
    expect(connector.calls).toBe(0);
  });

  it('run(sourceId) force une source ; une source sans synchronisation est refusée', async () => {
    const connector = new FakeConnector('winebid', 'prix', async () => ({ itemsFetched: 1, observations: [sale(900, 'x')] }));
    const { sync } = setup([connector]);
    expect((await sync.run('winebid'))[0]).toMatchObject({ sourceId: 'winebid', status: 'succes', itemsInserted: 1 });
    await expect(sync.run('open-food-facts')).rejects.toThrow(/ne se synchronise pas/);
    // grapeminds : conditions d'utilisation, jamais de collecte (même déclenchée par un administrateur).
    await expect(sync.run('grapeminds')).rejects.toThrow(/consultation à la demande uniquement \(conditions grapeminds\)/);
    await expect(sync.run('inconnue')).rejects.toThrow(/Source inconnue/);
  });

  it('lwin : le rapport de synchronisation donne les vins appariés, créés et complétés (#264)', async () => {
    vi.stubEnv('LWIN_CSV_URL', 'https://example.com/LWINdatabase.csv');
    const csv = [
      'LWIN,STATUS,DISPLAY_NAME,PRODUCER_TITLE,PRODUCER_NAME,WINE,COUNTRY,REGION,SUB_REGION,COLOUR,TYPE,SUB_TYPE,DESIGNATION,CLASSIFICATION',
      // Vin déjà au référentiel (nom exact) : apparié, LWIN ajouté.
      '1012316,Live,Chateau Margaux,Chateau,Margaux,NA,France,Bordeaux,Margaux,Red,Wine,Still,AOP,NA',
      // Producteur connu, cuvée absente : créée (mode « connus »).
      '1012317,Live,"Chateau Margaux, Pavillon Rouge",Chateau,Margaux,Pavillon Rouge,France,Bordeaux,Margaux,Red,Wine,Still,AOP,NA',
      // Producteur absent du référentiel : refusé, jamais créé en mode « connus ».
      '1100001,Live,"Inconnu, Cuvee",NA,Inconnu,Cuvee,Spain,Castilla y Leon,Ribera del Duero,Red,Wine,Still,DO,NA',
      '1999999,Live,Some Whisky,NA,Distillery,NA,France,Cognac,NA,NA,Spirit,NA,NA,NA',
    ].join('\n');
    const store = new MemoryMarketStore();
    const margaux = store.addWine({ name: 'Château Margaux', producer: 'Château Margaux', vintages: ['2015'] });
    const fetchMock = vi.fn(async () => new Response(csv, { headers: { 'content-type': 'text/csv' } }));
    const sync = new MarketSyncService(store, [new LwinConnector()], new MarketIngestionService(store), new MarketSummaryService(store), {
      fetch: fetchMock,
      sleep: async () => {},
      now: () => NOW,
      databaseConfigured: () => true,
    });
    const [run] = await sync.run('lwin');
    expect(run).toMatchObject({ sourceId: 'lwin', status: 'succes', itemsFetched: 4, rejectionReasons: { type_hors_perimetre: 1, producteur_inconnu: 1 } });
    const rapprochement = run.steps.find((step) => step.name === 'rapprochement');
    expect(rapprochement).toMatchObject({ inCount: 3, outCount: 2 });
    expect(rapprochement?.details).toEqual({ fiches_referentiel: 3, vins_apparies: 1, vins_crees: 1, vins_completes: 1 });
    expect(store.wines.find((wine) => wine.wineId === margaux.wineId)?.lwin7).toBe('1012316');
    // Le même rapport est relu par l'administration (journal persisté du passage).
    expect(store.runs.at(-1)?.steps).toEqual(run.steps);
  });

  it('import administrateur : erreurs par ligne et statut partiel', async () => {
    const { store, sync } = setup([]);
    const content = [
      'wine_name,vintage,kind,price,currency,observed_at,license,lot_number',
      'Château Margaux,2015,enchere_marteau,800,EUR,2026-06-01,Catalogue public 2026,1',
      'Château Margaux,2015,enchere_marteau,30,EUR,2026-06-01,Catalogue public 2026,2',
      'Château Margaux,15,enchere_marteau,800,EUR,2026-06-01,Catalogue public 2026,3',
    ].join('\n');
    const result = await sync.importFile({ sourceId: 'import-manuel', format: 'csv', content });
    expect(result).toMatchObject({ status: 'partiel', itemsFetched: 3, itemsInserted: 1, itemsRejected: 2 });
    expect(result.errors).toEqual([
      { line: 3, reason: 'prix_inferieur_seuil' },
      { line: 4, reason: 'vintage doit être une année plausible sur 4 chiffres ou « NV »' },
    ]);
    expect(store.sources.find((s) => s.id === 'import-manuel')!.lastStatus).toBe('partiel');
    await expect(sync.importFile({ sourceId: 'ebay', format: 'csv', content })).rejects.toThrow(/Import impossible/);
    await expect(sync.importFile({ sourceId: 'lwin', format: 'csv', content })).rejects.toThrow(/Import impossible/);
  });

  it("sources d'import : l'import manuel et les sources sous licence, jamais LWIN (#259)", () => {
    const importable = SOURCE_REGISTRY.filter(isImportableSource).map((source) => source.id);
    expect(importable).toContain(MANUAL_IMPORT_SOURCE_ID);
    expect(importable).not.toContain('lwin');
    expect(SOURCE_REGISTRY.filter((source) => source.access === 'licence').every(isImportableSource)).toBe(true);
    expect(importable).toHaveLength(1 + SOURCE_REGISTRY.filter((source) => source.access === 'licence').length);
  });

  it('import rejoué à l\'identique : « succes », rien réécrit (lignes déjà en base, pas un échec)', async () => {
    const { store, sync } = setup([]);
    const content = [
      'wine_name,vintage,kind,price,currency,observed_at,license,lot_number',
      'Château Margaux,2015,enchere_marteau,800,EUR,2026-06-01,Catalogue public 2026,1',
    ].join('\n');
    expect(await sync.importFile({ sourceId: 'import-manuel', format: 'csv', content })).toMatchObject({ status: 'succes', itemsInserted: 1 });
    const again = await sync.importFile({ sourceId: 'import-manuel', format: 'csv', content });
    expect(again).toMatchObject({ status: 'succes', itemsInserted: 0, itemsUpdated: 0, itemsRejected: 0, error: null });
    expect(again.steps.find((step) => step.name === 'stockage')!.details).toMatchObject({ inchangees: 1 });
    expect(store.observations).toHaveLength(1);
  });

  it('recalcule les millésimes vendus sur la plateforme depuis le dernier passage', async () => {
    const platform = new FakeConnector('prestige-bottles', 'interne', async () => ({ itemsFetched: 0 }));
    const { store, wine, sync } = setup([platform]);
    // Vente écrite par le déclencheur SQL `record_platform_sale` (simulée ici par l'ingestion).
    await new MarketIngestionService(store).ingest(
      { itemsFetched: 1, observations: [{ ...sale(950, 'p1'), kind: 'vente_plateforme' }] },
      { sourceId: 'prestige-bottles', runId: null, now: NOW },
    );
    const [result] = await sync.runDue();
    expect(result).toMatchObject({ sourceId: 'prestige-bottles', status: 'succes', itemsFetched: 1 });
    expect(platform.calls).toBe(0);
    expect(store.summaries.has(wine.vintages[0].id)).toBe(true);
  });
});

describe('autorisation du cron', () => {
  it('exige le Bearer CRON_SECRET (comparaison à temps constant)', () => {
    expect(authorizeCron('Bearer s3cret', 's3cret', true)).toEqual({ ok: true });
    expect(authorizeCron('Bearer wrong', 's3cret', true)).toEqual({ ok: false, code: 'cron-non-autorise' });
    expect(authorizeCron(null, 's3cret', false)).toEqual({ ok: false, code: 'cron-non-autorise' });
    expect(authorizeCron('s3cret', 's3cret', true)).toEqual({ ok: false, code: 'cron-non-autorise' });
  });

  it('503 en production sans secret, ouvert en développement', () => {
    expect(authorizeCron('Bearer x', undefined, true)).toEqual({ ok: false, code: 'cron-non-configure' });
    expect(authorizeCron(null, '', false)).toEqual({ ok: true });
  });
});
