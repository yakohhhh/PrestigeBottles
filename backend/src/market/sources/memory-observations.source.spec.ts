import { describe, expect, it, vi } from 'vitest';
import { FaitsPublicsConnector } from '../../market-data/connectors/faits-publics.connector';
import { createMarketDataServices } from '../../market-data/create-services';
import { FAITS_PUBLICS_VERSION } from '../../market-data/faits-publics.data';
import { sourceName } from '../../market-data/registry';
import { MemoryMarketStore } from '../../market-data/testing/memory-store';
import { MarketValuationService } from '../market-valuation.service';
import { MemoryObservationsSource } from './memory-observations.source';

const DAY = 86_400_000;
/** Lendemain de la version du jeu « faits publics » : aucune vente n'est dans le futur. */
const NOW = new Date(`${FAITS_PUBLICS_VERSION}T12:00:00Z`);
/** Taux fictifs stables (1 EUR = x devise), comme dans les tests du connecteur. */
const FAKE_RATES: Record<string, number> = {
  USD: 1.1, GBP: 0.85, CHF: 0.95, HKD: 8.6, SGD: 1.45, JPY: 160, AUD: 1.65, CAD: 1.5, CNY: 7.8, SEK: 11.4, NOK: 11.7, DKK: 7.46, NZD: 1.8, KRW: 1480, ZAR: 20,
};

/** Frankfurter simulé : séries `/{début}..{fin}` sur les jours ouvrés. */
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

/** Données de marché en mode mémoire (sans Supabase), alimentées par le jeu « faits publics ». */
function memoryServices() {
  return createMarketDataServices({
    databaseConfigured: () => false,
    connectors: [new FaitsPublicsConnector()],
    fetch: fakeFrankfurter,
    sleep: async () => {},
    now: () => NOW,
  });
}

/** Mode mémoire déjà synchronisé. */
async function setup() {
  const services = memoryServices();
  const [run] = await services.sync.runDue();
  expect(run).toMatchObject({ sourceId: 'faits-publics', status: 'succes', itemsRejected: 0 });
  const source = new MemoryObservationsSource(() => services, () => NOW.getTime());
  /** Cote publiée par la page Marché pour ce millésime (synthèse par millésime). */
  const marketWine = async (nom: string, millesime: string) => {
    const page = await services.query.listWines({ search: nom, vintage: millesime, eligibleOnly: false, pageSize: 20 });
    const wine = page.items.find((item) => item.wineName === nom && item.vintage === millesime);
    if (!wine) throw new Error(`${nom} ${millesime} absent du référentiel`);
    return wine;
  };
  return { services, source, marketWine };
}

describe('MemoryObservationsSource (valorisation des caves sans Supabase)', () => {
  it('valorise une bouteille de cave avec les ventes synchronisées en mémoire : même cote que la page Marché', async () => {
    const { source, marketWine } = await setup();
    const engine = new MarketValuationService([source]);

    const sales = await source.findComparables({ nom: 'La Rioja Alta Gran Reserva 904', millesime: '2010' });
    expect(sales).toHaveLength(3);
    for (const sale of sales) {
      expect(sale.source).toBe(sourceName('faits-publics'));
      expect(sale.priceEur).toBeGreaterThanOrEqual(50);
      expect(sale.reference).toBeTruthy();
    }

    for (const [nom, millesime] of [
      ['La Rioja Alta Gran Reserva 904', '2010'],
      ['Louis Roederer Cristal', '2012'],
      ['Sassicaia', '2016'],
    ] as const) {
      const wine = await marketWine(nom, millesime);
      expect(wine.basis).toBe('ventes-comparables');
      // Casse et accents indifférents, comme pour une bouteille saisie à la main.
      const valuation = await engine.estimate({ nom: nom.toLowerCase(), millesime });
      expect(valuation.basis).toBe('ventes-comparables');
      expect(valuation.stats.comparablesCount).toBe(wine.comparablesCount);
      expect(valuation.estimatedMid).toBe(wine.estimateMid);
      expect(valuation.estimatedLow).toBe(wine.estimateLow);
      expect(valuation.estimatedHigh).toBe(wine.estimateHigh);
    }
  });

  it('ne compte que les ventes conclues récentes et non exclues : jamais un prix marchand', async () => {
    const { services, source, marketWine } = await setup();
    const engine = new MarketValuationService([source]);

    // Prix publics d'un monopole seulement : contexte, aucune vente comparable.
    expect((await marketWine('Vega Sicilia Único', '2015')).retailAvgEur).toBeGreaterThan(0);
    expect(await source.findComparables({ nom: 'Vega Sicilia Único', millesime: '2015' })).toEqual([]);

    // Deux ventes conclues : exposées, mais pas de cote (minimum 3).
    const twoSales = await engine.estimate({ nom: 'Vega Sicilia Único', millesime: '2009' });
    expect(twoSales).toMatchObject({ basis: 'donnees-insuffisantes', estimatedMid: null });
    expect(twoSales.comparablesUsed).toHaveLength(2);

    // Une vente exclue par un administrateur sort des comparables.
    const rioja = await marketWine('La Rioja Alta Gran Reserva 904', '2010');
    const store = services.store as MemoryMarketStore;
    const sale = store.observations.find((o) => o.wine_vintage_id === rioja.wineVintageId && o.kind !== 'prix_marchand');
    if (!sale) throw new Error('vente La Rioja Alta 904 2010 introuvable');
    sale.excluded = true;
    expect(await source.findComparables({ nom: 'La Rioja Alta Gran Reserva 904', millesime: '2010' })).toHaveLength(2);
    expect((await engine.estimate({ nom: 'La Rioja Alta Gran Reserva 904', millesime: '2010' })).basis).toBe('donnees-insuffisantes');

    // Fenêtre de 36 mois : quatre ans plus tard, les ventes de 2024 ne comptent plus.
    const later = new MemoryObservationsSource(() => services, () => NOW.getTime() + 4 * 365 * DAY);
    expect(await later.findComparables({ nom: 'Louis Roederer Cristal', millesime: '2012' })).toEqual([]);
  });

  it('aucun comparable hors du mode mémoire, pour un vin inconnu ou un millésime invalide', async () => {
    const { services, source } = await setup();
    const query = { nom: 'Louis Roederer Cristal', millesime: '2012' };
    expect(await source.findComparables(query)).toHaveLength(5);
    for (const mode of ['supabase', 'aucun'] as const) {
      expect(await new MemoryObservationsSource(() => ({ mode, store: services.store }), () => NOW.getTime()).findComparables(query)).toEqual([]);
    }
    expect(await source.findComparables({ nom: 'Cuvée inconnue du référentiel', millesime: '2012' })).toEqual([]);
    expect(await source.findComparables({ nom: 'Louis Roederer Cristal', millesime: '20x2' })).toEqual([]);
    expect(await source.findComparables({ nom: '   ', millesime: '2012' })).toEqual([]);
  });

  it('instance neuve : attend la première synchronisation au lieu de répondre « données insuffisantes » (#193)', async () => {
    const services = memoryServices();
    let pass: Promise<unknown> | undefined;
    const firstSync = vi.fn(() => (pass ??= services.sync.runDue()));
    const source = new MemoryObservationsSource(() => services, () => NOW.getTime(), firstSync);
    const engine = new MarketValuationService([source]);
    expect((services.store as MemoryMarketStore).observations).toHaveLength(0);

    // Requêtes simultanées (tableau de bord) : une seule passe, attendue par toutes.
    const [valuation, sales] = await Promise.all([
      engine.estimate({ nom: 'Louis Roederer Cristal', millesime: '2012' }),
      source.findComparables({ nom: 'La Rioja Alta Gran Reserva 904', millesime: '2010' }),
    ]);
    expect(valuation.basis).toBe('ventes-comparables');
    expect(sales).toHaveLength(3);
    expect(firstSync).toHaveBeenCalledTimes(2);

    // Stockage rempli : plus aucune attente.
    await source.findComparables({ nom: 'Sassicaia', millesime: '2016' });
    expect(firstSync).toHaveBeenCalledTimes(2);
  });

  it('instance neuve : attente bornée, sans erreur si la passe échoue ou n’est pas programmée', async () => {
    const query = { nom: 'Louis Roederer Cristal', millesime: '2012' };
    const services = memoryServices();
    const stuck = new MemoryObservationsSource(() => services, () => NOW.getTime(), () => new Promise(() => {}), 5);
    expect(await stuck.findComparables(query)).toEqual([]);
    const failed = new MemoryObservationsSource(() => services, () => NOW.getTime(), () => Promise.reject(new Error('réseau')));
    expect(await failed.findComparables(query)).toEqual([]);
    const unscheduled = new MemoryObservationsSource(() => services, () => NOW.getTime(), () => null);
    expect(await unscheduled.findComparables(query)).toEqual([]);
  });

  it('instance neuve : l’échéance est partagée, une cave valorisée bouteille par bouteille n’attend pas N fois (#193)', async () => {
    const services = memoryServices();
    const stuck = new Promise<unknown>(() => {});
    const source = new MemoryObservationsSource(() => services, () => NOW.getTime(), () => stuck, 60);
    const engine = new MarketValuationService([source]);
    const started = Date.now();
    for (const nom of ['Louis Roederer Cristal', 'Sassicaia', 'La Rioja Alta Gran Reserva 904']) {
      await engine.estimate({ nom, millesime: '2012' });
    }
    // Une seule attente de 60 ms pour les trois bouteilles (et non 3 × 60 ms).
    expect(Date.now() - started).toBeLessThan(150);
  });
});
