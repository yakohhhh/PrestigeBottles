import { afterEach, describe, expect, it, vi } from 'vitest';
import { FrankfurterClient } from './frankfurter.connector';
import { mapOpenPricesItems, OPEN_PRICES_LICENSE, OpenPricesConnector, volumeFromProduct, type OpenPricesItem } from './open-prices.connector';
import { brandFromProduct, classifyBarcodeProduct, originFromCategories, wineNameFromProduct } from '../barcode-product';
import { MarketIngestionService } from '../ingestion.service';
import { MemoryMarketStore } from '../memory-store';
import { sourceDefinition } from '../registry';
import type { SyncContext } from '../types';

const NOW = new Date('2026-10-18T12:00:00Z');
const CHAMPAGNE_TAGS = ['en:beverages', 'en:alcoholic-beverages', 'en:wines', 'en:wines-from-france', 'en:sparkling-wines', 'en:champagnes'];

/** Prix au format de l'API Open Prices (champs relevés sur /api/v1/prices, réduits). */
function price(id: number, overrides: Partial<OpenPricesItem> = {}, product: Partial<NonNullable<OpenPricesItem['product']>> = {}): OpenPricesItem {
  return {
    id,
    type: 'PRODUCT',
    product_code: product.code ?? '3258438000001',
    product_name: 'LAURENT PERRIER CUVEE RSE 75CL',
    price: 79.9,
    price_is_discounted: false,
    price_without_discount: null,
    price_per: null,
    currency: 'EUR',
    date: '2026-09-24',
    duplicate_of: null,
    proof: { type: 'PRICE_TAG' },
    location: { osm_name: 'U Express Lyon Université', osm_brand: 'Super U', osm_address_country_code: 'FR' },
    product: {
      code: '3258438000001',
      product_name: 'Champagne cuvée rosé brut',
      brands: 'Laurent Perrier',
      product_quantity: 750,
      product_quantity_unit: 'ml',
      quantity: '75 cl',
      categories_tags: [...CHAMPAGNE_TAGS, 'en:rose-wines', 'fr:champagnes-roses'],
      ...product,
    },
    ...overrides,
  };
}

const PAYLOAD: OpenPricesItem[] = [
  price(335008),
  price(335010, { price: 57.57, product_name: 'MOET CHANDON ROSE IMP' }, { code: '3185370000335', product_name: 'Champagne Rosé Impérial', brands: 'Moet & Chandon' }),
  price(335009, { price: 70.29 }, { code: '3185370283905', product_name: 'Champagne Ruinart', brands: 'Ruinart' }),
  // Magnum : 105 € → 52,50 € les 75 cl (éligible) ; 85,50 € → 42,75 € (refusé).
  price(1001, { price: 105, date: '2026-08-14' }, { code: '3049614222252', product_name: 'Veuve Clicquot Brut', brands: 'Veuve Clicquot', product_quantity: 1500 }),
  price(1002, { price: 85.5 }, { code: '3185370001233', product_name: 'Moët & Chandon Impérial', brands: 'Moët & Chandon', product_quantity: 1500, product_quantity_unit: null }),
  // Millésime porté par le nom.
  price(1003, { price: 109.95, date: '2026-05-20' }, { code: '3049614185311', product_name: 'Millésime 2011', brands: 'Ruinart' }),
  // Cuvée du référentiel (Krug Grande Cuvée) : rattachée, jamais dupliquée.
  price(1004, { price: 249 }, { code: '3700299000014', product_name: 'Champagne Krug Grande Cuvée 171ème Édition', brands: 'Krug' }),
  // Hors périmètre : whisky, prix au kilo, doublon, sans contenance, sous le seuil.
  price(2001, { price: 63.17 }, { code: '5000299605202', product_name: 'Whisky', brands: 'Chivas Regal', categories_tags: ['en:alcoholic-beverages', 'en:spirits', 'en:whisky'] }),
  price(2002, { type: 'CATEGORY', price_per: 'KILOGRAM', product: null, product_code: null }),
  price(2003, { duplicate_of: 335008 }),
  price(2004, { price: 61.19, currency: 'USD', product_name: 'Veuve cliquot' }, { code: '0081753826015', product_name: 'Veuve cliquot', brands: null, product_quantity: null, quantity: null }),
  price(2005, { price: 24.9 }, { code: '3760003250019', product_name: 'Crémant de Loire brut', brands: 'Bouvet', categories_tags: ['en:wines', 'en:sparkling-wines', 'en:cremants'] }),
  price(335008),
];

function context(handler: (url: string, init?: RequestInit) => unknown): SyncContext & { calls: { url: string; init?: RequestInit }[] } {
  const calls: { url: string; init?: RequestInit }[] = [];
  return {
    calls,
    deadline: Date.now() + 60_000,
    fetch: async (url, init) => {
      calls.push({ url, init });
      return new Response(JSON.stringify(handler(url, init)), { status: 200, headers: { 'content-type': 'application/json' } });
    },
    sleep: async () => {},
    now: () => NOW,
    trackedWines: async () => [],
    latestFxRates: async () => ({ EUR: 1, USD: 1.1 }),
    lastSyncAt: null,
  };
}

afterEach(() => vi.unstubAllEnvs());

describe('Open Prices : produits à code-barres', () => {
  it('reconnaît vins et champagnes par les catégories, exclut les spiritueux', () => {
    expect(classifyBarcodeProduct(CHAMPAGNE_TAGS, 'Champagne Ruinart')).toEqual({ isWine: true, isExcluded: false, wineType: 'champagne' });
    expect(classifyBarcodeProduct(['en:wines', 'en:red-wines', 'fr:saint-joseph'], 'Terre de Schistes')).toMatchObject({ wineType: 'vin_rouge' });
    expect(classifyBarcodeProduct(['en:wines', 'en:sparkling-wines', 'en:rose-wines'], 'Crémant rosé')).toMatchObject({ wineType: 'vin_effervescent' });
    expect(classifyBarcodeProduct(['en:wines'], 'Château X rouge')).toMatchObject({ isWine: true, wineType: 'vin_rouge' });
    expect(classifyBarcodeProduct(['en:wines'], 'Cuvée X')).toMatchObject({ isWine: true, wineType: null });
    expect(classifyBarcodeProduct(['en:spirits', 'en:whisky'], 'Lagavulin 16')).toMatchObject({ isWine: false, isExcluded: true });
    expect(classifyBarcodeProduct(['en:wines', 'en:aromatized-wines'], 'Sangria')).toMatchObject({ isExcluded: true });
    expect(classifyBarcodeProduct(['en:beverages'], 'Chartreuse')).toMatchObject({ isWine: false });
    // Vins mutés (#198) : Jerez par catégorie ou par nom ; le ron reste un spiritueux.
    expect(classifyBarcodeProduct(['en:wines', 'en:fortified-wines', 'en:sherries'], 'Tio Pepe')).toMatchObject({ isWine: true, wineType: 'vin_mute' });
    expect(classifyBarcodeProduct(['en:wines'], 'Lustau Oloroso Jerez')).toMatchObject({ isWine: true, wineType: 'vin_mute' });
    // Porto-Vecchio (AOC corse) reste un vin tranquille, typé par son nom.
    expect(classifyBarcodeProduct(['en:wines'], 'Torraccia Corse Porto-Vecchio rosé')).toMatchObject({ isWine: true, wineType: 'vin_rose' });
    expect(classifyBarcodeProduct(['en:wines'], 'Ron añejo Reserva')).toMatchObject({ isWine: false, isExcluded: true });
  });

  it('construit un nom de cuvée lisible sans répéter la marque', () => {
    expect(wineNameFromProduct('Moët & Chandon', 'Champagne Rosé Impérial', 'Moet & Chandon')).toBe('Moët & Chandon Rosé Impérial');
    expect(wineNameFromProduct('Ruinart', 'Ruinart Blanc de Blancs 75cl')).toBe('Ruinart Blanc de Blancs');
    expect(wineNameFromProduct('Laurent-Perrier', 'LAURENT-PERRIER Cuvée Rosé', 'Laurent Perrier')).toBe('Laurent-Perrier Cuvée Rosé');
    expect(wineNameFromProduct('Deutz', 'Champagne AOP, brut')).toBe('Deutz Brut');
    expect(wineNameFromProduct('Ruinart', 'Millésime 2011')).toBe('Ruinart Millésime');
    expect(wineNameFromProduct('Ruinart', 'Champagne Ruinart')).toBe('Ruinart (cuvée non précisée)');
    expect(brandFromProduct('CHIVAS REGAL, Chivas')).toBe('Chivas Regal');
    expect(brandFromProduct('  ')).toBeNull();
  });

  it('déduit région, appellation et pays des catégories', () => {
    const appellations = [{ id: 'a1', name: 'Saint-Joseph', region: 'Rhone' as const }];
    expect(originFromCategories(['en:wines', 'en:red-wines', 'fr:saint-joseph'], 'vin_rouge', appellations)).toEqual({
      region: 'Rhone',
      appellation: { id: 'a1', name: 'Saint-Joseph' },
      country: 'FR',
    });
    expect(originFromCategories(['en:wines', 'fr:vins-de-bordeaux'], 'vin_rouge')).toMatchObject({ region: 'Bordeaux', appellation: null, country: 'FR' });
    expect(originFromCategories(['en:wines', 'en:wines-from-italy'], 'vin_rouge')).toMatchObject({ region: 'Autre', country: 'IT' });
    expect(originFromCategories(['en:wines', 'en:wines-from-spain', 'es:vinos-de-rioja'], 'vin_rouge')).toMatchObject({ region: 'Rioja', country: 'ES' });
    expect(originFromCategories(['en:wines', 'en:wines-from-spain'], 'vin_rouge')).toMatchObject({ region: 'EspagneAutre', country: 'ES' });
    expect(originFromCategories(['en:wines', 'es:vinos-de-ribera-del-duero'], 'vin_rouge')).toMatchObject({ region: 'RiberaDelDuero', country: 'ES' });
    expect(originFromCategories(['en:wines'], 'vin_blanc')).toMatchObject({ region: 'Autre', country: null });
    expect(originFromCategories(['en:champagnes'], 'champagne')).toMatchObject({ region: 'Champagne', country: 'FR' });
  });

  it('lit la contenance structurée, sinon les libellés', () => {
    expect(volumeFromProduct({ product_quantity: 1500, product_quantity_unit: null })).toBe(1500);
    expect(volumeFromProduct({ product_quantity: 75, product_quantity_unit: 'cl' })).toBe(750);
    expect(volumeFromProduct({ product_quantity: 1.5, product_quantity_unit: 'L' })).toBe(1500);
    expect(volumeFromProduct({ quantity: '37,5 cl' })).toBe(375);
    expect(volumeFromProduct({}, 'LAURENT PERRIER CUVEE RSE 75CL')).toBe(750);
    expect(volumeFromProduct({})).toBeNull();
  });
});

describe('Open Prices : mappage des prix', () => {
  it('produit des prix marchands traçables (jamais des ventes) et refuse le hors périmètre', () => {
    const { observations, products, rejected } = mapOpenPricesItems(PAYLOAD, { EUR: 1, USD: 1.1 });
    expect(observations.map((o) => o.externalRef)).toEqual(['335008', '335010', '335009', '1001', '1003', '1004']);
    expect(observations.every((o) => o.kind === 'prix_marchand' && o.license === OPEN_PRICES_LICENSE)).toBe(true);
    expect(observations[0]).toMatchObject({
      wineName: 'Champagne cuvée rosé brut',
      producer: 'Laurent Perrier',
      vintage: 'NV',
      wineType: 'champagne',
      price: 79.9,
      currency: 'EUR',
      volumeMl: 750,
      observedAt: '2026-09-24T00:00:00.000Z',
      country: 'FR',
      venue: 'U Express Lyon Université',
      url: 'https://prices.openfoodfacts.org/prices/335008',
      barcode: '3258438000001',
      raw: { priceId: 335008, proofType: 'PRICE_TAG', discounted: false, receiptLabel: 'LAURENT PERRIER CUVEE RSE 75CL' },
    });
    expect(observations.find((o) => o.externalRef === '1003')).toMatchObject({ vintage: '2011' });
    expect(observations.find((o) => o.externalRef === '1001')).toMatchObject({ volumeMl: 1500, price: 105 });
    expect(products.map((p) => p.barcode)).toEqual(['3258438000001', '3185370000335', '3185370283905', '3049614222252', '3049614185311', '3700299000014']);
    expect(rejected.map((r) => r.reason).sort()).toEqual(
      ['contenance_inconnue', 'doublon_source', 'prix_inferieur_seuil', 'prix_inferieur_seuil', 'prix_sans_produit', 'spiritueux'].sort(),
    );
  });

  it('interroge chaque catégorie avec un User-Agent, pagine et dédoublonne par identifiant', async () => {
    vi.stubEnv('OPEN_PRICES_CATEGORIES', 'en:wines,en:champagnes');
    const ctx = context((url) => {
      const params = new URL(url).searchParams;
      if (params.get('product__categories_tags__contains') === 'en:wines') {
        return params.get('page') === '1'
          ? { items: PAYLOAD.slice(0, 3), page: 1, pages: 2, size: 100, total: 4 }
          : { items: PAYLOAD.slice(3, 4), page: 2, pages: 2, size: 100, total: 4 };
      }
      return { items: PAYLOAD.slice(0, 2), page: 1, pages: 1, size: 100, total: 2 };
    });
    const output = await new OpenPricesConnector().fetch(ctx);
    expect(ctx.calls).toHaveLength(3);
    const first = new URL(ctx.calls[0].url);
    expect(first.origin + first.pathname).toBe('https://prices.openfoodfacts.org/api/v1/prices');
    expect(Object.fromEntries(first.searchParams)).toEqual({
      product__categories_tags__contains: 'en:wines',
      price__gte: '20',
      order_by: '-date',
      size: '100',
      page: '1',
    });
    expect((ctx.calls[0].init?.headers as Record<string, string>)['User-Agent']).toMatch(/^PrestigeBottles\/1\.0 \(/);
    expect(output.itemsFetched).toBe(4);
    expect(output.observations).toHaveLength(4);
    expect(output.barcodeProducts).toHaveLength(4);
    expect(output.partial).toBe(false);
  });

  it('est déclarée comme source publique de prix marchands', () => {
    expect(sourceDefinition('open-prices')).toMatchObject({ access: 'public', requiredEnv: [], produces: ['prix_marchand'] });
    expect(new OpenPricesConnector().isConfigured()).toBe(true);
  });
});

describe('Open Prices : ingestion et référentiel', () => {
  function setup() {
    const store = MemoryMarketStore.withReferentiel();
    const fetchMock = vi.fn(async () => new Response('{}', { status: 500 }));
    const service = new MarketIngestionService(store, new FrankfurterClient({ fetch: fetchMock, sleep: async () => {} }));
    return { store, service, fetchMock };
  }

  it('rattache au référentiel ou crée producteur + cuvée, code-barres conservé', async () => {
    const { store, service } = setup();
    const winesBefore = store.wines.length;
    const producersBefore = store.producers.length;
    const mapped = mapOpenPricesItems(PAYLOAD, { EUR: 1, USD: 1.1 });
    const report = await service.ingest(
      { itemsFetched: PAYLOAD.length, observations: mapped.observations, barcodeProducts: mapped.products, rejected: mapped.rejected },
      { sourceId: 'open-prices', runId: null, now: NOW },
    );
    expect(report).toMatchObject({ inserted: 6, updated: 0 });

    // Krug Grande Cuvée existait : code-barres ajouté, aucune nouvelle cuvée Krug.
    const krug = store.wines.find((w) => w.name === 'Krug Grande Cuvée')!;
    expect(krug.barcodes).toEqual(['3700299000014']);
    expect(store.wines.filter((w) => w.producerName === 'Krug')).toHaveLength(3);

    // Producteur connu (« Moet & Chandon » = Moët & Chandon) ; nouveau producteur Veuve Clicquot.
    const moet = store.wines.find((w) => w.name === 'Moët & Chandon Rosé Impérial')!;
    expect(moet).toMatchObject({ wineType: 'champagne', region: 'Champagne', country: 'FR', barcodes: ['3185370000335'] });
    expect(moet.metadata).toMatchObject({ source: 'open-prices', barcodes: ['3185370000335'], sourceProductName: 'Champagne Rosé Impérial' });
    expect(store.wines.find((w) => w.name === 'Laurent-Perrier Cuvée rosé brut')).toBeDefined();
    expect(store.wines.find((w) => w.name === 'Ruinart (cuvée non précisée)')).toBeDefined();
    expect(store.wines.length).toBe(winesBefore + 5);
    // « Veuve Clicquot » rattachée à « Veuve Clicquot Ponsardin » : aucun producteur créé.
    expect(store.producers.length).toBe(producersBefore);
    expect(store.wines.find((w) => w.name === 'Veuve Clicquot Ponsardin Brut')).toBeDefined();

    // Millésime : NV par défaut, 2011 quand le nom le porte.
    const ruinartMillesime = store.wines.find((w) => w.name === 'Ruinart Millésime')!;
    expect(ruinartMillesime.vintages.map((v) => v.vintage)).toEqual(['2011']);
    expect(moet.vintages.map((v) => v.vintage)).toEqual(['NV']);

    const magnum = store.observations.find((o) => o.external_ref === '1001')!;
    expect(magnum).toMatchObject({ format: 'magnum', price_eur: 105, price_eur_75cl: 52.5, raw: { match: 'code-barres' } });
  });

  it('réapparie par code-barres à la passe suivante, sans doublon', async () => {
    const { store, service } = setup();
    const mapped = mapOpenPricesItems(PAYLOAD, { EUR: 1 });
    const output = { itemsFetched: PAYLOAD.length, observations: mapped.observations, barcodeProducts: mapped.products };
    await service.ingest(output, { sourceId: 'open-prices', runId: null, now: NOW });
    const wines = store.wines.length;
    const again = await service.ingest(output, { sourceId: 'open-prices', runId: null, now: NOW });
    expect(again).toMatchObject({ inserted: 0, updated: 0, unchanged: 6 });
    expect(store.wines.length).toBe(wines);
    expect(store.observations).toHaveLength(6);
  });

  it('ne crée rien pour un produit sans marque ni origine établie', async () => {
    const { store, service } = setup();
    const before = store.wines.length;
    const report = await service.ingest(
      {
        itemsFetched: 1,
        observations: [
          {
            wineName: 'Cuvée Prestige',
            producer: 'Domaine Inconnu',
            vintage: 'NV',
            kind: 'prix_marchand',
            price: 80,
            currency: 'EUR',
            volumeMl: 750,
            observedAt: '2026-09-01T00:00:00Z',
            license: OPEN_PRICES_LICENSE,
            barcode: '3700000000017',
          },
        ],
        barcodeProducts: [{ barcode: '3700000000017', productName: 'Cuvée Prestige', brand: 'Domaine Inconnu', categories: ['en:wines', 'en:red-wines'], source: 'open-prices' }],
      },
      { sourceId: 'open-prices', runId: null, now: NOW },
    );
    expect(report.reasons).toEqual({ origine_inconnue: 1 });
    expect(store.wines.length).toBe(before);
  });
});
