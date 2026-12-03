import { describe, expect, it, vi } from 'vitest';
import { FrankfurterClient } from './connectors/frankfurter.connector';
import { FxService } from './fx';
import { MarketIngestionService } from './ingestion.service';
import { MemoryMarketStore } from './testing/memory-store';
import type { RawObservation } from './types';

const NOW = new Date('2026-10-18T12:00:00Z');

function obs(overrides: Partial<RawObservation> = {}): RawObservation {
  return {
    wineName: 'Château Margaux',
    vintage: '2015',
    kind: 'enchere_frais_inclus',
    price: 900,
    currency: 'EUR',
    observedAt: '2026-09-01T10:00:00Z',
    venue: "Sotheby's",
    license: 'Contrat test',
    ...overrides,
  };
}

/** Frankfurter simulé : 1 EUR = 0,85 GBP / 1,10 USD, quelle que soit la date. */
function frankfurter(calls: string[] = []) {
  const fetchMock = vi.fn(async (url: string) => {
    calls.push(url);
    const date = url.match(/\/(\d{4}-\d{2}-\d{2})\?/)?.[1] ?? '2026-10-16';
    return new Response(JSON.stringify({ base: 'EUR', date, rates: { GBP: 0.85, USD: 1.1 } }), { status: 200 });
  });
  return new FrankfurterClient({ fetch: fetchMock, sleep: async () => {} });
}

function setup() {
  const store = new MemoryMarketStore();
  const margaux = store.addWine({ name: 'Château Margaux', producer: 'Château Margaux', vintages: ['2015'] });
  const service = new MarketIngestionService(store, frankfurter());
  return { store, margaux, service };
}

describe('conversion de devises', () => {
  it('utilise fx_rates, puis Frankfurter pour une date manquante (mise en cache)', async () => {
    const store = new MemoryMarketStore();
    await store.upsertFxRates([{ currency: 'USD', date: '2026-08-28', ratePerEur: 1.2, source: 'test' }]);
    const calls: string[] = [];
    const fx = new FxService(store, frankfurter(calls));
    expect(await fx.rateFor('EUR', '2026-01-01')).toBe(1);
    // Samedi 29/08 : dernier taux connu du vendredi.
    expect(await fx.rateFor('usd', '2026-08-29T15:00:00Z')).toBe(1.2);
    expect(calls).toHaveLength(0);
    expect(await fx.rateFor('GBP', '2026-03-02')).toBe(0.85);
    expect(await fx.rateFor('GBP', '2026-03-02')).toBe(0.85);
    expect(calls).toHaveLength(1);
    expect(store.fx.some((r) => r.currency === 'GBP' && r.date === '2026-03-02')).toBe(true);
  });
});

describe('ingestion des observations', () => {
  it('convertit en euros, ramène à 75 cl et écrit une ligne traçable', async () => {
    const { store, margaux, service } = setup();
    const report = await service.ingest(
      { itemsFetched: 2, observations: [obs({ price: 1700, currency: 'GBP', format: 'magnum', externalRef: 'L77' }), obs({ price: 950 })] },
      { sourceId: 'sothebys', runId: 'run-1', now: NOW },
    );
    expect(report).toMatchObject({ inserted: 2, updated: 0, rejected: 0, affectedVintageIds: [margaux.vintages[0].id] });
    const magnum = store.observations.find((o) => o.external_ref === 'L77')!;
    expect(magnum).toMatchObject({
      currency: 'GBP',
      fx_rate_per_eur: 0.85,
      price_eur: 2000,
      price_eur_75cl: 1000,
      volume_ml: 1500,
      includes_buyer_premium: true,
      dedup_key: 'sothebys:L77',
      sync_run_id: 'run-1',
      match_confidence: 1,
    });
  });

  it('refuse spiritueux, prix < 50 € / 75 cl, vins inconnus et données invalides avec motifs comptés', async () => {
    const { store, service } = setup();
    const report = await service.ingest(
      {
        itemsFetched: 6,
        observations: [
          obs({ wineName: 'Cognac Hennessy XO', price: 200 }),
          obs({ price: 90, format: 'magnum' }), // 45 € / 75 cl
          obs({ wineName: 'Vin inconnu du référentiel' }),
          obs({ vintage: '1700' }),
          obs({ currency: 'XXX' }),
          obs({ observedAt: '2027-05-01' }),
        ],
      },
      { sourceId: 'import-manuel', runId: null, now: NOW },
    );
    expect(report.inserted).toBe(0);
    expect(report.rejected).toBe(6);
    expect(report.reasons).toEqual({
      spiritueux: 1,
      prix_inferieur_seuil: 1,
      vin_non_apparie: 1,
      millesime_invalide: 1,
      taux_change_indisponible: 1,
      date_invalide: 1,
    });
    expect(store.observations).toHaveLength(0);
  });

  it('crée le millésime manquant d\'un vin connu, jamais un vin depuis une annonce', async () => {
    const { store, margaux, service } = setup();
    const report = await service.ingest(
      {
        itemsFetched: 2,
        observations: [
          obs({ vintage: '2010' }),
          obs({ wineName: 'Pétrus', producer: 'Petrus', wineType: 'vin_rouge', region: 'Pomerol', kind: 'annonce_marketplace', price: 4000 }),
        ],
      },
      { sourceId: 'ebay', runId: null, now: NOW },
    );
    expect(report.inserted).toBe(1);
    expect(report.reasons).toEqual({ vin_non_apparie: 1 });
    expect(store.wines.find((w) => w.wineId === margaux.wineId)!.vintages.map((v) => v.vintage)).toEqual(['2015', '2010']);
    expect(store.wines).toHaveLength(1);
  });

  it('crée producteur + vin depuis un import portant un producteur et un type', async () => {
    const { store, service } = setup();
    const report = await service.ingest(
      { itemsFetched: 1, observations: [obs({ wineName: 'Pétrus', producer: 'Petrus', wineType: 'vin_rouge', region: 'Pomerol', price: 3500, line: 4 })] },
      { sourceId: 'import-manuel', runId: null, now: NOW, allowCreateWines: true },
    );
    expect(report.inserted).toBe(1);
    const petrus = store.wines.find((w) => w.name === 'Pétrus')!;
    expect(petrus).toMatchObject({ region: 'Bordeaux', wineType: 'vin_rouge' });
    expect(store.observations[0].raw).toMatchObject({ match: 'cree-depuis-import' });
  });

  it('déduplique dans le lot ; au second passage, ne réécrit que ce qui a changé', async () => {
    const { store, service } = setup();
    const batch = { itemsFetched: 2, observations: [obs({ externalRef: 'A' }), obs({ externalRef: 'A', price: 920 })] };
    const first = await service.ingest(batch, { sourceId: 'christies', runId: 'run-1', now: NOW });
    expect(first).toMatchObject({ inserted: 1, updated: 0, unchanged: 0 });
    expect(store.observations[0].price).toBe(920);
    // Même contenu (même empreinte) : rien n'est réécrit, la synthèse reste à vérifier.
    const second = await service.ingest(batch, { sourceId: 'christies', runId: 'run-2', now: NOW });
    expect(second).toMatchObject({ inserted: 0, updated: 0, unchanged: 1, affectedVintageIds: [], unchangedVintageIds: [store.observations[0].wine_vintage_id] });
    expect(store.observations).toHaveLength(1);
    expect(store.observations[0].sync_run_id).toBe('run-1');
    // Prix corrigé à la source : réécrit.
    const third = await service.ingest({ itemsFetched: 1, observations: [obs({ externalRef: 'A', price: 930 })] }, { sourceId: 'christies', runId: 'run-3', now: NOW });
    expect(third).toMatchObject({ inserted: 0, updated: 1, unchanged: 0 });
    expect(store.observations[0]).toMatchObject({ price: 930, sync_run_id: 'run-3' });
  });

  it('rattache les refus aux lignes d\'import', async () => {
    const { service } = setup();
    const report = await service.ingest(
      { itemsFetched: 2, observations: [obs({ price: 20, line: 3 })], rejected: [{ reason: 'ligne_invalide', detail: 'kind inconnu', line: 1 }] },
      { sourceId: 'import-manuel', runId: null, now: NOW },
    );
    expect(report.lineErrors).toEqual([
      { line: 1, reason: 'kind inconnu' },
      { line: 3, reason: 'prix_inferieur_seuil' },
    ]);
  });

  it('enregistre taux, référentiel et notes critiques', async () => {
    const { store, margaux, service } = setup();
    const report = await service.ingest(
      {
        itemsFetched: 4,
        fxRates: [{ currency: 'CHF', date: '2026-10-16', ratePerEur: 0.94, source: 'BCE via Frankfurter' }],
        wines: [
          { name: 'Château Margaux', producer: { name: 'Château Margaux' }, lwin7: '1012316', wineType: 'vin_rouge', region: 'Bordeaux', country: 'FR' },
          { name: 'Pavillon Rouge du Château Margaux', producer: { name: 'Château Margaux' }, wineType: 'vin_rouge', region: 'Bordeaux', country: 'FR' },
          { name: 'Inconnu', producer: { name: 'Producteur absent' }, wineType: 'vin_rouge', region: 'Bordeaux', country: 'FR' },
        ],
        createProducers: false,
        criticScores: [
          { wineName: 'Chateau Margaux', vintage: '2015', score: 98.5, source: 'GlobalWineScore' },
          { wineName: 'Vin absent', vintage: '2015', score: 90, source: 'GlobalWineScore' },
        ],
      },
      { sourceId: 'lwin', runId: null, now: NOW },
    );
    expect(report.fxRatesStored).toBe(1);
    expect(report.reference).toMatchObject({ winesMatched: 1, winesUpdated: 1, winesCreated: 1, producersCreated: 0 });
    // Rapport du référentiel dans le journal du passage (#264), sans double compte.
    expect(report.steps.find((step) => step.name === 'rapprochement')?.details).toMatchObject({ fiches_referentiel: 3, vins_apparies: 1, vins_crees: 1, vins_completes: 1 });
    expect(report.reasons).toEqual({ producteur_inconnu: 1, vin_non_apparie: 1 });
    expect(store.wines.find((w) => w.wineId === margaux.wineId)!.lwin7).toBe('1012316');
    expect(store.criticScores.get(margaux.vintages[0].id)).toEqual({ score: 98.5, source: 'GlobalWineScore' });
  });

  it('référentiel et observations dans le même lot : chaque vin créé compté une seule fois (#264)', async () => {
    const { store, service } = setup();
    const report = await service.ingest(
      {
        itemsFetched: 2,
        // Créé par le référentiel (producteur connu)…
        wines: [{ name: 'Pavillon Rouge du Château Margaux', producer: { name: 'Château Margaux' }, wineType: 'vin_rouge', region: 'Bordeaux', country: 'FR' }],
        createProducers: false,
        // … puis un autre créé depuis une observation.
        observations: [obs({ wineName: 'Pétrus', producer: 'Petrus', wineType: 'vin_rouge', region: 'Pomerol', price: 3500, line: 2 })],
      },
      { sourceId: 'import-manuel', runId: null, now: NOW, allowCreateWines: true },
    );
    expect(report.inserted).toBe(1);
    expect(store.wines).toHaveLength(3);
    expect(report.reference).toMatchObject({ winesCreated: 2 });
    // 1 (référentiel) + 1 (observation) : jamais 3.
    expect(report.steps.find((step) => step.name === 'rapprochement')?.details).toMatchObject({ fiches_referentiel: 1, vins_crees: 2, 'methode_cree-depuis-import': 1 });
  });
});
