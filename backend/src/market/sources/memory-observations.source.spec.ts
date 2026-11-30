import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FaitsPublicsConnector } from '../../market-data/connectors/faits-publics.connector';
import { createMarketDataServices } from '../../market-data/create-services';
import { FAITS_PUBLICS_VERSION } from '../../market-data/faits-publics.data';
import { slugify } from '../../market-data/normalize';
import { sourceName } from '../../market-data/registry';
import { connecteurAvecVentesFictives, FICHES_AVEC_FICHE_FICTIVE, JEU_AVEC_VENTES_FICTIVES, lot } from '../../market-data/testing/faits-publics-fictifs';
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

/**
 * Données de marché en mode mémoire (sans Supabase), synchronisées depuis le
 * jeu « faits publics » complété de ventes fictives (les scénarios reposaient
 * sur les lignes de Waddington's, retirées du jeu : `testing/faits-publics-fictifs.ts`).
 */
function memoryServices() {
  return createMarketDataServices({
    databaseConfigured: () => false,
    connectors: [connecteurAvecVentesFictives()],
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
  // Horloge figée à NOW : le moteur appelé sans `asOf` lit l'horloge murale ; sans elle,
  // les ventes fictives sortent de la fenêtre de 36 mois et le test casse à date fixe.
  beforeEach(() => {
    vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('une Reserva ne reçoit pas les ventes de la Gran Reserva, sans Supabase non plus (mention de vieillissement, #196)', async () => {
    // Deux cuvées concurrentes du même producteur, chacune avec ses ventes fictives : la Gran Reserva du
    // référentiel et une Reserva ajoutée au stockage (hors référentiel, donc la ligne de `lot()` est
    // renommée), sans alias pour que l'appariement passe par la similarité trigramme.
    // Viña Bosconia : la Reserva n'est pas au référentiel (la Tondonia Reserva y est entrée avec l'extension espagnole).
    const GRAN_RESERVA = 'López de Heredia Viña Bosconia Gran Reserva';
    const RESERVA = 'López de Heredia Viña Bosconia Reserva';
    const reservaLot = (house: string, day: string, lotNumber: number, price: number) => {
      const row = lot(GRAN_RESERVA, '2012', house, day, lotNumber, price);
      return { ...row, wine_name: RESERVA, url: `${row.url}-reserva`, external_ref: row.external_ref.replace(slugify(GRAN_RESERVA), slugify(RESERVA)) };
    };
    const ventes = [
      lot(GRAN_RESERVA, '2012', 'B', '2024-12-03', 80, 280),
      lot(GRAN_RESERVA, '2012', 'C', '2025-12-02', 81, 290),
      lot(GRAN_RESERVA, '2012', 'D', '2026-06-02', 82, 300),
      reservaLot('B', '2024-12-03', 83, 60),
      reservaLot('C', '2025-12-02', 84, 62),
      reservaLot('D', '2026-06-02', 85, 65),
    ];
    const services = createMarketDataServices({
      databaseConfigured: () => false,
      connectors: [new FaitsPublicsConnector([...JEU_AVEC_VENTES_FICTIVES, ...ventes], FAITS_PUBLICS_VERSION, FICHES_AVEC_FICHE_FICTIVE)],
      fetch: fakeFrankfurter,
      sleep: async () => {},
      now: () => NOW,
    });
    (services.store as MemoryMarketStore).addWine({ name: RESERVA, producer: 'R. López de Heredia Viña Tondonia' });
    const [run] = await services.sync.runDue();
    expect(run).toMatchObject({ sourceId: 'faits-publics', status: 'succes', itemsRejected: 0 });
    const source = new MemoryObservationsSource(() => services, () => NOW.getTime());
    const prices = async (nom: string) => (await source.findComparables({ nom, millesime: '2012' })).map((sale) => sale.priceEur);

    // Libellé de catalogue sans « Viña » : les deux cuvées en contiennent tous les mots. Sans la mention, le
    // moteur s'abstiendrait et la Reserva perdrait ses propres ventes ; avec elle, la Gran Reserva est
    // écartée et chaque libellé rejoint sa cuvée.
    expect(await prices('López de Heredia Bosconia Reserva')).toEqual([65, 62, 60]);
    expect((await source.matchWine({ nom: 'López de Heredia Bosconia Reserva', millesime: '2012' }))?.wineName).toBe(RESERVA);
    expect(await prices('López de Heredia Bosconia Gran Reserva')).toEqual([300, 290, 280]);
  });

  it('valorise une bouteille de cave avec les ventes synchronisées en mémoire : même cote que la page Marché', async () => {
    const { source, marketWine } = await setup();
    const engine = new MarketValuationService([source]);

    const sales = await source.findComparables({ nom: 'Louis Roederer Cristal Rosé', millesime: '2012' });
    expect(sales).toHaveLength(6);
    for (const sale of sales) {
      expect(sale.source).toBe(sourceName('faits-publics'));
      expect(sale.sourceId).toBe('faits-publics');
      expect(sale.priceEur).toBeGreaterThanOrEqual(50);
      expect(sale.reference).toBeTruthy();
      // Maison, pays et devise gardés jusqu'au comparable (#194).
      expect(sale.venue).toBeTruthy();
      expect(sale.currency).toMatch(/^[A-Z]{3}$/);
    }

    for (const [nom, millesime] of [
      ['Louis Roederer Cristal Rosé', '2012'],
      ['Dominus', '2013'],
      ['Sassicaia', '2016'],
    ] as const) {
      const wine = await marketWine(nom, millesime);
      expect(wine.basis).toBe('ventes-comparables');
      // Casse et accents indifférents, comme pour une bouteille saisie à la main.
      const valuation = await engine.estimate({ nom: nom.toLowerCase(), millesime }, { asOf: NOW });
      expect(valuation.basis).toBe('ventes-comparables');
      expect(valuation.stats.comparablesCount).toBe(wine.comparablesCount);
      expect(valuation.estimatedMid).toBe(Math.round(wine.estimateMid!));
      expect(valuation.estimatedLow).toBe(Math.round(wine.estimateLow!));
      expect(valuation.estimatedHigh).toBe(Math.round(wine.estimateHigh!));
      for (const used of valuation.comparablesUsed) {
        expect(used.house).toBeTruthy();
        expect(used.saleKey).toMatch(/^(enchere|bourse|plateforme):/);
      }
    }
  });

  it('plusieurs lots d\'une seule vente (Louis Roederer Cristal 2012, 5 lots d\'une vente fictive) : « données insuffisantes » en cave comme sur la page Marché', async () => {
    const { source, marketWine } = await setup();
    const sales = await source.findComparables({ nom: 'Louis Roederer Cristal', millesime: '2012' });
    expect(sales).toHaveLength(5);
    expect(new Set(sales.map((sale) => `${sale.venue}|${sale.saleDate}`)).size).toBe(1);
    const valuation = await new MarketValuationService([source]).estimate({ nom: 'Louis Roederer Cristal', millesime: '2012' }, { asOf: NOW });
    expect(valuation).toMatchObject({ basis: 'donnees-insuffisantes', estimatedMid: null, estimatedLow: null, estimatedHigh: null });
    expect(valuation.stats).toMatchObject({ comparablesCount: 1, lotsCount: 5, housesCount: 1 });
    expect(valuation.insufficientReason).toContain("5 lots vendus d'une seule vente");
    expect(valuation.comparablesUsed.map((used) => used.lotsInSale)).toEqual([5, 5, 5, 5, 5]);
    expect(await marketWine('Louis Roederer Cristal', '2012')).toMatchObject({ basis: 'donnees-insuffisantes', estimateMid: null, comparablesCount: 1 });
  });

  it('ne compte que les ventes conclues récentes et non exclues : jamais un prix marchand', async () => {
    const { services, source, marketWine } = await setup();
    const engine = new MarketValuationService([source]);

    // Prix publics d'un monopole seulement : contexte, aucune vente comparable.
    expect((await marketWine('Vega Sicilia Único', '2015')).retailAvgEur).toBeGreaterThan(0);
    expect(await source.findComparables({ nom: 'Vega Sicilia Único', millesime: '2015' })).toEqual([]);

    // Deux lots d'une seule vente fictive (Louis Roederer Cristal 2008, aucune vente réelle) : exposés, mais pas de cote.
    const twoLots = await engine.estimate({ nom: 'Louis Roederer Cristal', millesime: '2008' }, { asOf: NOW });
    expect(twoLots).toMatchObject({ basis: 'donnees-insuffisantes', estimatedMid: null });
    expect(twoLots.comparablesUsed).toHaveLength(2);
    expect(twoLots.stats).toMatchObject({ comparablesCount: 1, lotsCount: 2 });

    // Une vente exclue par un administrateur sort des comparables : Sassicaia 2020 (3 lots fictifs + 1 vente
    // réelle du relevé du 2026-11-23 = 4 ventes) perd sa cote dès qu'il ne reste plus que 2 ventes distinctes.
    const petrus = await marketWine('Sassicaia', '2020');
    expect((await engine.estimate({ nom: 'Sassicaia', millesime: '2020' }, { asOf: NOW })).basis).toBe('ventes-comparables');
    const store = services.store as MemoryMarketStore;
    const sales = store.observations
      .filter((o) => o.wine_vintage_id === petrus.wineVintageId && o.kind !== 'prix_marchand')
      .sort((x, y) => y.observed_at.localeCompare(x.observed_at));
    expect(sales).toHaveLength(4);
    sales[0].excluded = true;
    sales[1].excluded = true;
    expect(await source.findComparables({ nom: 'Sassicaia', millesime: '2020' })).toHaveLength(2);
    expect((await engine.estimate({ nom: 'Sassicaia', millesime: '2020' }, { asOf: NOW })).basis).toBe('donnees-insuffisantes');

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
      engine.estimate({ nom: 'Dominus', millesime: '2013' }, { asOf: NOW }),
      source.findComparables({ nom: 'Louis Roederer Cristal Rosé', millesime: '2012' }),
    ]);
    expect(valuation.basis).toBe('ventes-comparables');
    expect(sales).toHaveLength(6);
    expect(firstSync).toHaveBeenCalledTimes(2);

    // Stockage rempli : plus aucune attente.
    await source.findComparables({ nom: 'Sassicaia', millesime: '2016' });
    expect(firstSync).toHaveBeenCalledTimes(2);
  });

  it('instance neuve : le rapprochement (matchWine, fiche bouteille et recherche) attend aussi la première synchronisation (#193)', async () => {
    const services = memoryServices();
    let pass: Promise<unknown> | undefined;
    const firstSync = vi.fn(() => (pass ??= services.sync.runDue()));
    const source = new MemoryObservationsSource(() => services, () => NOW.getTime(), firstSync);
    expect((services.store as MemoryMarketStore).observations).toHaveLength(0);

    // Appelé seul (InsightsService, en parallèle de la cote) : sans attente, le
    // référentiel serait encore vide et la fiche perdrait son rapprochement.
    const match = await source.matchWine({ nom: 'Dominus', millesime: '2013' });
    expect(firstSync).toHaveBeenCalledTimes(1);
    expect(match).toMatchObject({ wineName: 'Dominus', vintage: '2013', method: 'exact', confidence: 1 });
    const page = await services.query.listWines({ search: 'Dominus', vintage: '2013', eligibleOnly: false, pageSize: 20 });
    expect(match?.wineVintageId).toBe(page.items.find((item) => item.wineName === 'Dominus' && item.vintage === '2013')?.wineVintageId);
  });

  it('instance neuve : attente bornée, sans erreur si la passe échoue ou n’est pas programmée', async () => {
    const query = { nom: 'Louis Roederer Cristal Rosé', millesime: '2012' };
    const services = memoryServices();
    const stuck = new MemoryObservationsSource(() => services, () => NOW.getTime(), () => new Promise(() => {}), 5);
    expect(await stuck.findComparables(query)).toEqual([]);
    const failed = new MemoryObservationsSource(() => services, () => NOW.getTime(), () => Promise.reject(new Error('réseau')));
    expect(await failed.findComparables(query)).toEqual([]);
    const unscheduled = new MemoryObservationsSource(() => services, () => NOW.getTime(), () => null);
    expect(await unscheduled.findComparables(query)).toEqual([]);
  });

  it('instance neuve : l’échéance est partagée, une cave valorisée bouteille par bouteille n’attend pas N fois (#193)', async () => {
    // Durée mesurée : horloge réelle (l'échéance est calculée sur Date.now).
    vi.useRealTimers();
    const services = memoryServices();
    const stuck = new Promise<unknown>(() => {});
    const source = new MemoryObservationsSource(() => services, () => NOW.getTime(), () => stuck, 60);
    const engine = new MarketValuationService([source]);
    const started = performance.now();
    for (const nom of ['Louis Roederer Cristal Rosé', 'Sassicaia', 'Dominus']) {
      await engine.estimate({ nom, millesime: '2013' });
    }
    // Une seule attente de 60 ms pour les trois bouteilles (et non 3 × 60 ms).
    expect(performance.now() - started).toBeLessThan(150);
  });
});
