/**
 * Capture des données publiques utilisées par la démonstration du pipeline :
 * - Open Prices (Open Food Facts, ODbL) : mêmes catégories, même seuil de
 *   requête et même pagination que le connecteur `open-prices`
 *   (backend/src/market-data/connectors/open-prices.connector.ts) ;
 * - taux de référence BCE via Frankfurter : derniers taux publiés et série
 *   journalière couvrant les dates des prix en devise étrangère.
 *
 * Aucune clé, aucun scraping : deux API publiques documentées, appelées au
 * rythme d'une requête par seconde avec un User-Agent identifiant l'application.
 */

export const OPEN_PRICES_API = 'https://prices.openfoodfacts.org/api/v1/prices';
export const FRANKFURTER_API = 'https://api.frankfurter.dev/v1';
/** Miroir de OPEN_PRICES_CATEGORIES (connecteur). */
export const CATEGORIES = ['en:wines', 'en:champagnes', 'en:sparkling-wines', 'en:red-wines', 'en:white-wines', 'en:rose-wines'];
/** Miroir de FX_CURRENCIES (connecteur Frankfurter). */
export const FX_CURRENCIES = ['USD', 'GBP', 'CHF', 'HKD', 'SGD', 'JPY', 'AUD', 'CAD', 'CNY'];
export const QUERY = { price__gte: '20', order_by: '-date', size: '100' };
export const MAX_PAGES = 10;
export const USER_AGENT = 'PrestigeBottles/1.0 (https://github.com/prestigebottles; cotes vins et champagnes)';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function getJson(url) {
  for (let attempt = 0; ; attempt += 1) {
    const response = await fetch(url, { headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' } });
    if (response.ok) return response.json();
    if (attempt >= 2 || (response.status < 500 && response.status !== 429)) {
      throw new Error(`${url} → HTTP ${response.status}`);
    }
    await sleep(1_000 * (attempt + 1));
  }
}

/** Prix Open Prices bruts (réponses de l'API), dédoublonnés par identifiant comme dans le connecteur. */
export async function captureOpenPrices() {
  const capturedAt = new Date().toISOString();
  const items = new Map();
  // Pseudonymes et commentaires des contributeurs retirés (minimisation RGPD).
  const withoutContributors = (value) => {
    if (Array.isArray(value)) return value.map(withoutContributors);
    if (!value || typeof value !== 'object') return value;
    return Object.fromEntries(Object.entries(value).filter(([key]) => key !== 'owner' && key !== 'owner_comment').map(([key, v]) => [key, withoutContributors(v)]));
  };
  const requests = [];
  for (const category of CATEGORIES) {
    for (let page = 1; page <= MAX_PAGES; page += 1) {
      const params = new URLSearchParams({ product__categories_tags__contains: category, ...QUERY, page: String(page) });
      const url = `${OPEN_PRICES_API}?${params.toString()}`;
      const payload = await getJson(url);
      const list = Array.isArray(payload.items) ? payload.items : [];
      for (const item of list) if (typeof item?.id === 'number' && !items.has(item.id)) items.set(item.id, withoutContributors(item));
      requests.push({ category, page, url, total: payload.total ?? null, pages: payload.pages ?? null, itemIds: list.map((item) => item.id) });
      await sleep(1_000);
      if (!list.length || page >= Number(payload.pages ?? 1)) break;
    }
  }
  return {
    source: 'Open Prices — Open Food Facts contributors',
    licence: 'ODbL 1.0 (Open Database License)',
    api: OPEN_PRICES_API,
    documentation: 'https://prices.openfoodfacts.org/api/docs',
    capturedAt,
    query: { categories: CATEGORIES, params: QUERY, maxPages: MAX_PAGES, userAgent: USER_AGENT },
    requests,
    itemCount: items.size,
    items: [...items.values()],
  };
}

/** Taux BCE (base EUR) : derniers taux + série journalière sur la période des prix en devise. */
export async function captureFxRates(openPrices) {
  const capturedAt = new Date().toISOString();
  const symbols = FX_CURRENCIES.join(',');
  const latestUrl = `${FRANKFURTER_API}/latest?base=EUR&symbols=${symbols}`;
  const latest = await getJson(latestUrl);
  const foreign = openPrices.items.filter((item) => item.currency && item.currency !== 'EUR' && /^\d{4}-\d{2}-\d{2}$/.test(item.date ?? ''));
  let series = null;
  let seriesUrl = null;
  if (foreign.length) {
    const dates = foreign.map((item) => item.date).sort();
    // Une semaine avant la première date : couvre week-ends et jours fériés.
    const start = new Date(Date.parse(`${dates[0]}T00:00:00Z`) - 7 * 86_400_000).toISOString().slice(0, 10);
    const end = dates[dates.length - 1];
    const currencies = [...new Set(foreign.map((item) => item.currency))].filter((code) => /^[A-Z]{3}$/.test(code)).sort();
    seriesUrl = `${FRANKFURTER_API}/${start}..${end}?base=EUR&symbols=${currencies.join(',')}`;
    series = await getJson(seriesUrl);
  }
  return {
    source: 'Banque centrale européenne — taux de référence, via Frankfurter (api.frankfurter.dev)',
    licence: 'Données publiques BCE ; Frankfurter, service libre (MIT) sans clé',
    documentation: 'https://frankfurter.dev',
    capturedAt,
    latestUrl,
    latest,
    seriesUrl,
    series,
  };
}
