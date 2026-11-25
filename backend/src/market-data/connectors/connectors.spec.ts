import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SyncContext, TrackedWine } from '../types';
import { EbayConnector, mapEbayListing, mapEbaySale } from './ebay.connector';
import { FrankfurterConnector, mapFrankfurterRates } from './frankfurter.connector';
import { GlobalWineScoreConnector, mapGwsResults } from './global-wine-score.connector';
import { feedPrefix, LicensedFeedConnector } from './licensed-feed.connector';
import { LivexConnector, mapLivexItem, parseLwin18 } from './liv-ex.connector';
import { LwinConnector, mapLwinRow } from './lwin.connector';
import { isValidBarcode, mapOffProduct, OpenFoodFactsClient } from './open-food-facts';
import { mapWikidataBindings, WikidataConnector } from './wikidata.connector';
import { mapWineSearcherResponse, WineSearcherConnector } from './wine-searcher.connector';
import { sourceDefinition } from '../registry';

const NOW = new Date('2026-10-18T12:00:00Z');
const MARGAUX: TrackedWine = {
  wineVintageId: '11111111-1111-4111-8111-111111111111',
  wineId: 'w1',
  wineName: 'Château Margaux',
  producerName: 'Château Margaux',
  vintage: '2015',
  lwin7: '1012316',
  lwin11: '10123162015',
};

type Handler = (url: string, init?: RequestInit) => unknown;

function jsonResponse(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(typeof body === 'string' ? body : JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });
}

function context(handler: Handler, tracked: TrackedWine[] = [MARGAUX]): SyncContext & { calls: { url: string; init?: RequestInit }[] } {
  const calls: { url: string; init?: RequestInit }[] = [];
  return {
    calls,
    deadline: Date.now() + 60_000,
    fetch: async (url, init) => {
      calls.push({ url, init });
      const result = handler(url, init);
      return result instanceof Response ? result : jsonResponse(result);
    },
    sleep: async () => {},
    now: () => NOW,
    trackedWines: async () => tracked,
    latestFxRates: async () => ({ EUR: 1, GBP: 0.85, USD: 1.1 }),
    lastSyncAt: null,
  };
}

afterEach(() => vi.unstubAllEnvs());

describe('Frankfurter (BCE)', () => {
  it('mappe les taux et ignore une base autre que EUR', async () => {
    expect(mapFrankfurterRates({ base: 'EUR', date: '2026-10-16', rates: { USD: 1.1, GBP: 0.85, BAD: -1 } })).toEqual([
      { currency: 'USD', date: '2026-10-16', ratePerEur: 1.1, source: 'BCE via Frankfurter' },
      { currency: 'GBP', date: '2026-10-16', ratePerEur: 0.85, source: 'BCE via Frankfurter' },
    ]);
    expect(mapFrankfurterRates({ base: 'USD', date: '2026-10-16', rates: { EUR: 0.9 } })).toEqual([]);
    const ctx = context(() => ({ base: 'EUR', date: '2026-10-16', rates: { USD: 1.1 } }));
    const output = await new FrankfurterConnector().fetch(ctx);
    expect(output.fxRates).toHaveLength(1);
    expect(ctx.calls[0].url).toBe('https://api.frankfurter.dev/v1/latest?base=EUR&symbols=USD,GBP,CHF,HKD,SGD,JPY,AUD,CAD,CNY');
  });

  it('réessaie sur 429 / 5xx en respectant Retry-After', async () => {
    let attempts = 0;
    const sleeps: number[] = [];
    const ctx = context(() => (++attempts < 3 ? jsonResponse({}, attempts === 1 ? 429 : 503, { 'retry-after': '2' }) : { base: 'EUR', date: '2026-10-16', rates: { USD: 1.1 } }));
    ctx.sleep = async (ms) => {
      sleeps.push(ms);
    };
    const output = await new FrankfurterConnector().fetch(ctx);
    expect(output.fxRates).toHaveLength(1);
    expect(sleeps).toEqual([2000, 2000]);
  });
});

describe('Wikidata', () => {
  it('mappe les domaines (région, type, identifiant) et écarte les entités sans libellé', async () => {
    const bindings = [
      { item: { type: 'uri', value: 'http://www.wikidata.org/entity/Q1' }, itemLabel: { type: 'literal', value: 'Château Exemple' }, countryCode: { type: 'literal', value: 'FR' }, adminLabel: { type: 'literal', value: 'Pauillac' } },
      { item: { type: 'uri', value: 'http://www.wikidata.org/entity/Q2' }, itemLabel: { type: 'literal', value: 'Maison Exemple' }, countryCode: { type: 'literal', value: 'FR' }, adminLabel: { type: 'literal', value: 'Épernay' } },
      { item: { type: 'uri', value: 'http://www.wikidata.org/entity/Q3' }, itemLabel: { type: 'literal', value: 'Q3' }, countryCode: { type: 'literal', value: 'FR' } },
      { item: { type: 'uri', value: 'http://www.wikidata.org/entity/Q4' }, itemLabel: { type: 'literal', value: 'Bodega Ejemplo' }, countryCode: { type: 'literal', value: 'ES' }, website: { type: 'uri', value: 'https://example.es' } },
    ];
    expect(mapWikidataBindings(bindings)).toEqual([
      { name: 'Château Exemple', wikidataId: 'Q1', country: 'FR', region: 'Bordeaux', kind: 'chateau', website: null },
      { name: 'Maison Exemple', wikidataId: 'Q2', country: 'FR', region: 'Champagne', kind: 'maison_champagne', website: null },
      // Espagnol sans indice de région : « EspagneAutre », jamais « Autre » (#197).
      { name: 'Bodega Ejemplo', wikidataId: 'Q4', country: 'ES', region: 'EspagneAutre', kind: 'autre', website: 'https://example.es' },
    ]);
    const ctx = context(() => ({ results: { bindings } }));
    const output = await new WikidataConnector().fetch(ctx);
    expect(output).toMatchObject({ itemsFetched: 3, createProducers: true });
    expect(new Headers(ctx.calls[0].init?.headers).get('user-agent')).toMatch(/^PrestigeBottlesBot\/1\.0/);
  });
});

describe('LWIN', () => {
  const row = {
    lwin: '1012316',
    status: 'Live',
    display_name: 'Chateau Margaux, Margaux',
    producer_title: 'Chateau',
    producer_name: 'Margaux',
    wine: '',
    country: 'France',
    region: 'Bordeaux',
    sub_region: 'Margaux',
    colour: 'Red',
    type: 'Wine',
    sub_type: 'Still',
    designation: 'AOP',
    classification: 'Premier Grand Cru Classe',
  };

  it('garde les vins, écarte spiritueux et références obsolètes', () => {
    expect(mapLwinRow(row)).toMatchObject({
      name: 'Chateau Margaux',
      producer: { name: 'Chateau Margaux', region: 'Bordeaux', country: 'FR' },
      appellation: { name: 'Margaux', designation: 'AOP' },
      lwin7: '1012316',
      wineType: 'vin_rouge',
      region: 'Bordeaux',
    });
    expect(mapLwinRow({ ...row, region: 'Champagne', sub_type: 'Sparkling', colour: 'White' })).toMatchObject({ wineType: 'champagne', region: 'Champagne' });
    expect(mapLwinRow({ ...row, type: 'Fortified Wine', country: 'Portugal' })).toMatchObject({ wineType: 'vin_mute', region: 'Autre', country: 'PT' });
    // Jerez : vin muté, pas liquoreux ni spiritueux (#198).
    expect(mapLwinRow({ ...row, type: 'Fortified Wine', country: 'Spain', region: 'Andalucia', sub_region: 'Jerez-Xeres-Sherry', colour: 'White' })).toMatchObject({
      wineType: 'vin_mute',
      region: 'Jerez',
      country: 'ES',
    });
    // Espagne : la sous-région (DO) précise la région administrative (#197).
    expect(mapLwinRow({ ...row, country: 'Spain', region: 'Castilla y Leon', sub_region: 'Ribera del Duero' })).toMatchObject({
      region: 'RiberaDelDuero',
      country: 'ES',
      appellation: { name: 'Ribera del Duero', region: 'RiberaDelDuero' },
    });
    expect(mapLwinRow({ ...row, country: 'Spain', region: 'Galicia', sub_region: 'Rias Baixas' })).toMatchObject({ region: 'RiasBaixas' });
    expect(mapLwinRow({ ...row, type: 'Spirit' })).toEqual({ reason: 'type_hors_perimetre' });
    expect(mapLwinRow({ ...row, status: 'Obsolete' })).toEqual({ reason: 'lwin_obsolete' });
    expect(mapLwinRow({ ...row, lwin: '12' })).toEqual({ reason: 'lwin_invalide' });
  });

  it('télécharge le CSV officiel (colonnes en majuscules)', async () => {
    vi.stubEnv('LWIN_CSV_URL', 'https://example.com/lwin.csv');
    const csv = [
      'LWIN,STATUS,DISPLAY_NAME,PRODUCER_TITLE,PRODUCER_NAME,WINE,COUNTRY,REGION,SUB_REGION,COLOUR,TYPE,SUB_TYPE,DESIGNATION,CLASSIFICATION',
      '1012316,Live,"Chateau Margaux, Margaux",Chateau,Margaux,,France,Bordeaux,Margaux,Red,Wine,Still,AOP,',
      '1999999,Live,Some Whisky,,Distillery,,Scotland,Speyside,,,Spirit,,,',
    ].join('\n');
    const output = await new LwinConnector().fetch(context(() => new Response(csv, { headers: { 'content-type': 'text/csv' } })));
    expect(output).toMatchObject({ itemsFetched: 2, createProducers: false, rejected: [{ reason: 'pays_inconnu' }] });
    expect(output.wines).toHaveLength(1);
  });

  it('traite le marqueur « NA » du fichier officiel comme un champ vide (titre, cuvée, sous-région, classement)', () => {
    const header = ['LWIN', 'STATUS', 'DISPLAY_NAME', 'PRODUCER_TITLE', 'PRODUCER_NAME', 'WINE', 'COUNTRY', 'REGION', 'SUB_REGION', 'COLOUR', 'TYPE', 'SUB_TYPE', 'DESIGNATION', 'CLASSIFICATION'];
    const row = (cells: string[]) => Object.fromEntries(header.map((name, i) => [name.toLowerCase(), cells[i]]));
    const margaux = mapLwinRow(row(['1012781', 'Live', 'Chateau Margaux', 'Chateau', 'Margaux', 'NA', 'France', 'Bordeaux', 'Margaux', 'Red', 'Wine', 'Still', 'AOC', '1er Cru Classe']));
    expect(margaux).toMatchObject({ name: 'Chateau Margaux', producer: { name: 'Chateau Margaux' }, appellation: { name: 'Margaux' }, classification: '1er Cru Classe' });
    const schieferkopf = mapLwinRow(row(['1119999', 'Live', 'Schieferkopf Riesling', 'NA', 'Schieferkopf', 'Riesling', 'France', 'Alsace', 'NA', 'White', 'Wine', 'Still', 'NA', 'NA']));
    expect(schieferkopf).toMatchObject({ name: 'Schieferkopf Riesling', producer: { name: 'Schieferkopf' }, appellation: null, classification: null });
    // Producteur absent : ligne invalide, jamais un producteur « NA ».
    expect(mapLwinRow(row(['1100001', 'Live', 'Vin sans producteur', 'NA', 'NA', 'Cuvee', 'France', 'Bordeaux', 'NA', 'Red', 'Wine', 'Still', 'NA', 'NA']))).toEqual({ reason: 'ligne_invalide' });
  });

  it('applique LWIN_COUNTRIES avant le plafond LWIN_MAX_ROWS (#198)', async () => {
    vi.stubEnv('LWIN_CSV_URL', 'https://example.com/lwin.csv');
    vi.stubEnv('LWIN_COUNTRIES', 'España');
    vi.stubEnv('LWIN_MAX_ROWS', '1');
    const csv = [
      'LWIN,STATUS,DISPLAY_NAME,PRODUCER_TITLE,PRODUCER_NAME,WINE,COUNTRY,REGION,SUB_REGION,COLOUR,TYPE,SUB_TYPE,DESIGNATION,CLASSIFICATION',
      '1012316,Live,"Chateau Margaux, Margaux",Chateau,Margaux,,France,Bordeaux,Margaux,Red,Wine,Still,AOP,',
      '1012781,Live,"Vega Sicilia, Unico",,Vega Sicilia,Unico,Spain,Castilla y Leon,Ribera del Duero,Red,Wine,Still,DO,',
      '1100537,Live,"Lustau, Oloroso",,Lustau,Oloroso,Spain,Andalucia,Jerez-Xeres-Sherry,White,Fortified Wine,,DO,',
    ].join('\n');
    const output = await new LwinConnector().fetch(context(() => new Response(csv, { headers: { 'content-type': 'text/csv' } })));
    expect(output.wines.map((wine) => [wine.name, wine.country])).toEqual([['Vega Sicilia Unico', 'ES']]);
    expect(output.rejected).toEqual([{ reason: 'pays_non_retenu' }]);
    // Deux vins espagnols pour un plafond d'un : import partiel signalé.
    expect(output.partial).toBe(true);
  });

  it('refuse une valeur illisible de LWIN_COUNTRIES au lieu de désactiver le filtre (#198)', async () => {
    vi.stubEnv('LWIN_CSV_URL', 'https://example.com/lwin.csv');
    vi.stubEnv('LWIN_COUNTRIES', 'ES,Espagna');
    const connector = new LwinConnector();
    await expect(connector.fetch(context(() => new Response('LWIN\n', { headers: { 'content-type': 'text/csv' } })))).rejects.toThrow(/Espagna/);
  });
});

describe('Open Food Facts', () => {
  it('identifie sans prix et reconnaît les spiritueux', () => {
    expect(isValidBarcode('3012345678901')).toBe(true);
    expect(isValidBarcode('12ab')).toBe(false);
    const wine = mapOffProduct('3012345678901', {
      status: 1,
      product: { product_name: 'Champagne Brut', brands: 'Maison X, Groupe Y', quantity: '75 cl', categories_tags: ['en:alcoholic-beverages', 'en:wines', 'en:champagnes'] },
    });
    expect(wine).toMatchObject({ found: true, name: 'Champagne Brut', brand: 'Maison X', volumeMl: 750, isWine: true, isSpirit: false, license: 'ODbL' });
    expect(mapOffProduct('1', { status: 1, product: { product_name: 'Cognac VSOP', categories_tags: ['en:spirits'] } })).toMatchObject({ isSpirit: true, isWine: false });
    expect(mapOffProduct('1', { status: 0 })).toMatchObject({ found: false });
  });

  it('interroge l\'API v2 et traite 404 comme « non trouvé »', async () => {
    const urls: string[] = [];
    const client = new OpenFoodFactsClient({
      fetch: async (url) => {
        urls.push(url);
        return jsonResponse({ status: 0 }, 404);
      },
    });
    await expect(client.lookupBarcode('3012345678901')).resolves.toMatchObject({ found: false });
    expect(urls[0]).toMatch(/^https:\/\/world\.openfoodfacts\.org\/api\/v2\/product\/3012345678901\.json\?fields=/);
    await expect(client.lookupBarcode('abc')).rejects.toThrow(/Code-barres invalide/);
  });
});

describe('GlobalWineScore', () => {
  it('non configuré sans jeton', () => {
    vi.stubEnv('GLOBAL_WINE_SCORE_TOKEN', '');
    expect(new GlobalWineScoreConnector().isConfigured()).toBe(false);
    expect(new GlobalWineScoreConnector().missingConfiguration()).toEqual(['GLOBAL_WINE_SCORE_TOKEN']);
  });

  it('pagine avec l\'en-tête Token et mappe les notes', async () => {
    vi.stubEnv('GLOBAL_WINE_SCORE_TOKEN', 'secret-token');
    vi.stubEnv('GWS_MAX_PAGES', '2');
    const ctx = context((url) =>
      url.includes('offset=100')
        ? { next: null, results: [{ wine: 'Petrus', vintage: '2010', score: 98.2, lwin: 1012345 }] }
        : {
            next: 'https://api.globalwinescore.com/globalwinescores/latest/?limit=100&offset=100',
            results: [
              { wine: 'Château Margaux', vintage: '2015', score: '97.5', lwin: '1012316', lwin_11: '10123162015' },
              { wine: 'Sans millésime', vintage: 'abc', score: 90 },
            ],
          },
    );
    const output = await new GlobalWineScoreConnector().fetch(ctx);
    expect(ctx.calls).toHaveLength(2);
    expect(new Headers(ctx.calls[0].init?.headers).get('authorization')).toBe('Token secret-token');
    expect(output.criticScores).toEqual([
      { wineName: 'Château Margaux', vintage: '2015', score: 97.5, lwin7: '1012316', lwin11: '10123162015', source: 'GlobalWineScore' },
      { wineName: 'Petrus', vintage: '2010', score: 98.2, lwin7: '1012345', lwin11: null, source: 'GlobalWineScore' },
    ]);
    expect(mapGwsResults([{ wine: 'X', vintage: '2015', score: 140 }])).toEqual([]);
  });
});

describe('Wine-Searcher', () => {
  it('mappe moyenne / min / max en prix marchands à clés distinctes', () => {
    const { observations } = mapWineSearcherResponse(
      { 'wine-searcher': { 'return-code': '0', 'list-currency-code': 'EUR', 'wine-details': [{ 'wine-name': 'Chateau Margaux', 'price-average': '1012.50', 'price-min': '890', 'price-max': '1400' }] } },
      MARGAUX,
      NOW,
    );
    expect(observations.map((o) => [o.kind, o.price, o.currency, o.externalRef])).toEqual([
      ['prix_marchand', 1012.5, 'EUR', `${MARGAUX.wineVintageId}:avg:2026-10-18`],
      ['prix_marchand', 890, 'EUR', `${MARGAUX.wineVintageId}:min:2026-10-18`],
      ['prix_marchand', 1400, 'EUR', `${MARGAUX.wineVintageId}:max:2026-10-18`],
    ]);
    expect(observations[0].raw).toMatchObject({ stat: 'avg' });
    expect(mapWineSearcherResponse({ 'wine-searcher': { 'return-code': '1' } }, MARGAUX, NOW)).toEqual({ observations: [], rejected: 'vin_absent_chez_la_source' });
    expect(mapWineSearcherResponse({ price_average: 50, wine_name: 'Château Palmer' }, MARGAUX, NOW).rejected).toBe('vin_non_apparie');
  });

  it('interroge par vin suivi sans exposer la clé dans les erreurs', async () => {
    vi.stubEnv('WINE_SEARCHER_API_KEY', 'ws-key');
    const ctx = context(() => ({ price_average: 1000, currency: 'GBP' }));
    const output = await new WineSearcherConnector().fetch(ctx);
    const url = new URL(ctx.calls[0].url);
    expect(url.searchParams.get('Xwinename')).toBe('Château Margaux');
    expect(url.searchParams.get('Xvintage')).toBe('2015');
    expect(output.observations).toHaveLength(1);
    expect(output.observations![0].currency).toBe('GBP');

    const failing = context(() => jsonResponse({}, 401));
    // #253 : l'URL est réduite à son origine, la clé (et toute la query) disparaît.
    await expect(new WineSearcherConnector().fetch(failing)).rejects.toThrow(/^HTTP 401 sur https:\/\/[^/?\s]+$/);
  });
});

describe('Liv-ex', () => {
  it('décode le LWIN-18 et ramène les prix de caisse à la bouteille', () => {
    expect(parseLwin18('101231620150600750')).toEqual({ lwin11: '10123162015', caseSize: 6, bottleMl: 750 });
    expect(parseLwin18('1012316')).toBeNull();
    const observations = mapLivexItem(
      { lwin: '101231620151200750', currency: 'GBP', lastTrade: { price: 9600, date: '2026-10-10' }, bestBid: 9000, bestOffer: { price: 10200 } },
      MARGAUX,
      NOW,
    );
    expect(observations.map((o) => [o.kind, o.price, o.lotQuantity, o.observedAt.slice(0, 10)])).toEqual([
      ['transaction_bourse', 800, 12, '2026-10-10'],
      ['demande_bourse', 750, 12, '2026-10-18'],
      ['offre_bourse', 850, 12, '2026-10-18'],
    ]);
    // Taille de caisse par défaut (12) et magnum lu dans la réponse.
    expect(mapLivexItem({ lwin: '10123162015', bestOffer: 6000, bottleSize: 150, caseSize: 6 }, MARGAUX, NOW)[0]).toMatchObject({
      price: 1000,
      format: 'magnum',
      volumeMl: 1500,
    });
  });

  it('envoie les en-têtes CLIENT_KEY / CLIENT_SECRET et les LWIN-11 suivis', async () => {
    vi.stubEnv('LIVEX_CLIENT_KEY', 'k');
    vi.stubEnv('LIVEX_CLIENT_SECRET', 's');
    const ctx = context(() => ({ priceData: [{ lwin: '10123162015', bestBid: 9000 }] }));
    const output = await new LivexConnector().fetch(ctx);
    const headers = new Headers(ctx.calls[0].init?.headers);
    expect(headers.get('client_key')).toBe('k');
    expect(headers.get('client_secret')).toBe('s');
    expect(headers.get('accept')).toBe('application/json');
    expect(JSON.parse(String(ctx.calls[0].init?.body))).toEqual({ lwin: ['10123162015'], currency: 'gbp' });
    expect(output.observations).toHaveLength(1);
  });
});

describe('eBay', () => {
  it('filtre les titres : spiritueux, autre millésime, autre vin', () => {
    const base = { itemId: 'v1|123|0', price: { value: '1080.00', currency: 'EUR' }, itemWebUrl: 'https://www.ebay.fr/itm/123' };
    expect(mapEbayListing({ ...base, title: 'Château Margaux 2015 - lot de 6 bouteilles' }, MARGAUX, 'EBAY_FR', NOW)).toMatchObject({
      kind: 'annonce_marketplace',
      price: 180,
      lotQuantity: 6,
      externalRef: 'annonce:v1|123|0',
      wineVintageId: MARGAUX.wineVintageId,
    });
    expect(mapEbayListing({ ...base, title: 'Château Margaux 2016' }, MARGAUX, 'EBAY_FR', NOW)).toEqual({ reason: 'millesime_different' });
    expect(mapEbayListing({ ...base, title: 'Pavillon Rouge 2015' }, MARGAUX, 'EBAY_FR', NOW)).toEqual({ reason: 'vin_non_apparie' });
    expect(mapEbayListing({ ...base, title: 'Cognac Château Margaux 2015' }, MARGAUX, 'EBAY_FR', NOW)).toEqual({ reason: 'spiritueux' });
    expect(
      mapEbaySale({ itemId: 'x', title: 'Chateau Margaux 2015 magnum', lastSoldPrice: { value: '1900', currency: 'GBP' }, lastSoldDate: '2026-10-01T10:00:00Z' }, MARGAUX, 'EBAY_GB', NOW),
    ).toMatchObject({ kind: 'vente_marketplace', format: 'magnum', currency: 'GBP', observedAt: '2026-10-01T10:00:00.000Z' });
  });

  it('obtient un jeton OAuth puis interroge Browse et, si activé, Marketplace Insights', async () => {
    vi.stubEnv('EBAY_CLIENT_ID', 'id');
    vi.stubEnv('EBAY_CLIENT_SECRET', 'secret');
    vi.stubEnv('EBAY_MARKETPLACES', 'EBAY_FR,EBAY_GB');
    vi.stubEnv('EBAY_MARKETPLACE_INSIGHTS', '1');
    const ctx = context((url) => {
      if (url.endsWith('/identity/v1/oauth2/token')) return { access_token: 'tok', expires_in: 7200 };
      if (url.includes('/item_summary/search')) return { itemSummaries: [{ itemId: url.includes('GBP') ? 'gb1' : 'fr1', title: 'Chateau Margaux 2015', price: { value: '950', currency: url.includes('GBP') ? 'GBP' : 'EUR' } }] };
      return { itemSales: [] };
    });
    const output = await new EbayConnector().fetch(ctx);
    const token = ctx.calls.find((c) => c.url.endsWith('/oauth2/token'))!;
    expect(new Headers(token.init?.headers).get('authorization')).toBe(`Basic ${Buffer.from('id:secret').toString('base64')}`);
    expect(String(token.init?.body)).toContain('scope=https%3A%2F%2Fapi.ebay.com%2Foauth%2Fapi_scope');
    const browse = ctx.calls.filter((c) => c.url.includes('/item_summary/search'));
    expect(browse.map((c) => new Headers(c.init?.headers).get('x-ebay-c-marketplace-id'))).toEqual(['EBAY_FR', 'EBAY_GB']);
    expect(decodeURIComponent(browse[1].url)).toContain('price:[38..],priceCurrency:GBP');
    expect(ctx.calls.some((c) => c.url.includes('/marketplace_insights/v1_beta/item_sales/search'))).toBe(true);
    expect(output.observations).toHaveLength(2);
  });
});

describe('flux licenciés des maisons de ventes', () => {
  it('dérive le préfixe des variables du registre', () => {
    expect(feedPrefix(sourceDefinition('hart-davis-hart')!)).toBe('HDH');
    expect(feedPrefix(sourceDefinition('sothebys')!)).toBe('SOTHEBYS');
  });

  it('lit un flux JSON au format modèle avec jeton Bearer et refuse les natures non produites', async () => {
    vi.stubEnv('SOTHEBYS_FEED_URL', 'https://feeds.example.com/sothebys.json');
    vi.stubEnv('SOTHEBYS_FEED_TOKEN', 'feed-token');
    const ctx = context(() => [
      { wine_name: 'Château Margaux', vintage: '2015', kind: 'enchere_frais_inclus', price: 950, observed_at: '2026-09-01', lot_number: '12', license: 'Accord Sothebys 2026' },
      { wine_name: 'Château Margaux', vintage: '2015', kind: 'prix_marchand', price: 950, observed_at: '2026-09-01', license: 'Accord' },
    ]);
    const connector = new LicensedFeedConnector('sothebys');
    expect(connector.isConfigured()).toBe(true);
    const output = await connector.fetch(ctx);
    expect(new Headers(ctx.calls[0].init?.headers).get('authorization')).toBe('Bearer feed-token');
    expect(output.observations).toHaveLength(1);
    expect(output.observations![0]).toMatchObject({ venue: "Sotheby's Wine", lotNumber: '12' });
    expect(output.rejected).toEqual([{ reason: 'ligne_invalide', detail: 'kind « prix_marchand » non autorisé pour cette source', line: 2 }]);
  });

  it('non configuré tant que l\'URL et le jeton manquent', () => {
    vi.stubEnv('DROUOT_FEED_URL', '');
    vi.stubEnv('DROUOT_FEED_TOKEN', '');
    expect(new LicensedFeedConnector('drouot').missingConfiguration()).toEqual(['DROUOT_FEED_URL', 'DROUOT_FEED_TOKEN']);
  });
});
