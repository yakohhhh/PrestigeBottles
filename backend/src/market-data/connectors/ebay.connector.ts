import { looksLikeSpirit, MIN_BOTTLE_PRICE_EUR } from '../../shared/eligibility';
import { envInt, envList, envUrl, envValue } from '../env';
import { BudgetExceededError, requestJson, SourceHttpError } from '../http';
import { lotQuantityFromTitle, normalizeCountry, normalizeCurrency, parseFormat, parseVolumeMl, titleMatchConfidence, vintageFromTitle } from '../normalize';
import { isEnvConfigured, missingEnv } from '../registry';
import type { ConnectorOutput, FetchLike, MarketConnector, RawObservation, SyncContext, TrackedWine } from '../types';
import { rotateTracked } from './rotation';

const REQUIRED_ENV = ['EBAY_CLIENT_ID', 'EBAY_CLIENT_SECRET'];
const BROWSE_SCOPE = 'https://api.ebay.com/oauth/api_scope';
const INSIGHTS_SCOPE = 'https://api.ebay.com/oauth/api_scope/buy.marketplace.insights';
const LICENSE = 'eBay API License Agreement (Browse / Marketplace Insights)';
/** Part minimale des mots du nom de vin présents dans le titre de l'annonce. */
export const EBAY_TITLE_CONFIDENCE = 0.6;

/** Devise de chaque place de marché eBay (filtre de prix côté API). */
const MARKETPLACE_CURRENCY: Record<string, string> = {
  EBAY_FR: 'EUR',
  EBAY_DE: 'EUR',
  EBAY_IT: 'EUR',
  EBAY_ES: 'EUR',
  EBAY_BE: 'EUR',
  EBAY_NL: 'EUR',
  EBAY_AT: 'EUR',
  EBAY_IE: 'EUR',
  EBAY_GB: 'GBP',
  EBAY_US: 'USD',
  EBAY_CH: 'CHF',
  EBAY_AU: 'AUD',
  EBAY_CA: 'CAD',
  EBAY_HK: 'HKD',
  EBAY_SG: 'SGD',
};

interface EbayAmount {
  value?: string;
  currency?: string;
}

interface EbayItemSummary {
  itemId?: string;
  title?: string;
  price?: EbayAmount;
  itemWebUrl?: string;
  itemLocation?: { country?: string };
  itemCreationDate?: string;
  condition?: string;
}

interface EbayItemSale {
  itemId?: string;
  title?: string;
  lastSoldPrice?: EbayAmount;
  lastSoldDate?: string;
  totalSoldQuantity?: number;
  itemWebUrl?: string;
  itemLocation?: { country?: string };
}

type Rejection = { reason: string };

/**
 * Contrôles communs d'un titre d'annonce : pas de spiritueux, millésime
 * présent et identique, nom du vin suivi reconnu. Jamais de création de vin.
 */
export function screenEbayTitle(title: string, tracked: TrackedWine, now: Date): Rejection | { confidence: number } {
  if (looksLikeSpirit(title)) return { reason: 'spiritueux' };
  const vintage = vintageFromTitle(title, now);
  if (tracked.vintage !== 'NV' && vintage !== tracked.vintage) return { reason: 'millesime_different' };
  const confidence = titleMatchConfidence(tracked.wineName, title);
  if (confidence < EBAY_TITLE_CONFIDENCE) return { reason: 'vin_non_apparie' };
  return { confidence };
}

function priceOf(amount: EbayAmount | undefined): { price: number; currency: string } | null {
  const price = Number(amount?.value);
  const currency = normalizeCurrency(amount?.currency);
  return Number.isFinite(price) && price > 0 && currency ? { price, currency } : null;
}

/**
 * Annonce active (Browse API) → `annonce_marketplace`. Le prix d'un lot est
 * ramené à la bouteille (quantité lue dans le titre : « x6 », « 6 bouteilles »).
 */
export function mapEbayListing(item: EbayItemSummary, tracked: TrackedWine, marketplace: string, now: Date): RawObservation | Rejection {
  const title = item.title?.trim() ?? '';
  const amount = priceOf(item.price);
  if (!title || !item.itemId || !amount) return { reason: 'ligne_invalide' };
  const screen = screenEbayTitle(title, tracked, now);
  if ('reason' in screen) return screen;
  const lot = lotQuantityFromTitle(title);
  const volumeMl = parseVolumeMl(title);
  return {
    wineName: tracked.wineName,
    producer: tracked.producerName,
    vintage: tracked.vintage,
    wineVintageId: tracked.wineVintageId,
    matchConfidence: screen.confidence,
    kind: 'annonce_marketplace',
    price: amount.price / lot,
    currency: amount.currency,
    format: parseFormat(title) ?? 'bouteille',
    volumeMl,
    lotQuantity: lot,
    observedAt: now.toISOString(),
    country: normalizeCountry(item.itemLocation?.country),
    venue: `eBay (${marketplace})`,
    url: item.itemWebUrl && /^https:\/\//.test(item.itemWebUrl) ? item.itemWebUrl : null,
    // Une annonce = une ligne, mise à jour à chaque passage (pas d'historique gonflé).
    externalRef: `annonce:${item.itemId}`,
    license: LICENSE,
    raw: { title: title.slice(0, 300), itemId: item.itemId, marketplace, condition: item.condition ?? null },
  };
}

/** Vente conclue (Marketplace Insights) → `vente_marketplace`. */
export function mapEbaySale(item: EbayItemSale, tracked: TrackedWine, marketplace: string, now: Date): RawObservation | Rejection {
  const title = item.title?.trim() ?? '';
  const amount = priceOf(item.lastSoldPrice);
  const soldAt = item.lastSoldDate ? new Date(item.lastSoldDate) : null;
  if (!title || !item.itemId || !amount || !soldAt || Number.isNaN(soldAt.getTime())) return { reason: 'ligne_invalide' };
  const screen = screenEbayTitle(title, tracked, now);
  if ('reason' in screen) return screen;
  const lot = lotQuantityFromTitle(title);
  return {
    wineName: tracked.wineName,
    producer: tracked.producerName,
    vintage: tracked.vintage,
    wineVintageId: tracked.wineVintageId,
    matchConfidence: screen.confidence,
    kind: 'vente_marketplace',
    price: amount.price / lot,
    currency: amount.currency,
    format: parseFormat(title) ?? 'bouteille',
    volumeMl: parseVolumeMl(title),
    lotQuantity: lot,
    observedAt: soldAt.toISOString(),
    country: normalizeCountry(item.itemLocation?.country),
    venue: `eBay (${marketplace})`,
    url: item.itemWebUrl && /^https:\/\//.test(item.itemWebUrl) ? item.itemWebUrl : null,
    externalRef: `vente:${item.itemId}:${soldAt.toISOString().slice(0, 10)}`,
    license: LICENSE,
    raw: { title: title.slice(0, 300), itemId: item.itemId, marketplace, totalSoldQuantity: item.totalSoldQuantity ?? null },
  };
}

/** Jeton d'application eBay (client credentials), mis en cache jusqu'à expiration. */
export class EbayTokenProvider {
  private cache = new Map<string, { token: string; expiresAt: number }>();

  async token(scope: string, fetchImpl: FetchLike, sleep: (ms: number) => Promise<void>, deadline?: number): Promise<string> {
    const cached = this.cache.get(scope);
    if (cached && cached.expiresAt > Date.now() + 60_000) return cached.token;
    const id = envValue('EBAY_CLIENT_ID');
    const secret = envValue('EBAY_CLIENT_SECRET');
    if (!id || !secret) throw new Error('Identifiants eBay manquants');
    const body = await requestJson<{ access_token?: string; expires_in?: number }>(
      `${envUrl('EBAY_API_URL', 'https://api.ebay.com')}/identity/v1/oauth2/token`,
      {
        method: 'POST',
        headers: {
          Authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString('base64')}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({ grant_type: 'client_credentials', scope }).toString(),
      },
      { fetch: fetchImpl, sleep, deadline, retries: 1 },
    );
    if (!body.access_token) throw new Error('Jeton eBay absent de la réponse OAuth');
    this.cache.set(scope, { token: body.access_token, expiresAt: Date.now() + (body.expires_in ?? 7200) * 1000 });
    return body.access_token;
  }
}

/**
 * Connecteur `ebay` : annonces actives (Browse API, `annonce_marketplace`)
 * et, si `EBAY_MARKETPLACE_INSIGHTS=1` (accès accordé par eBay), ventes
 * conclues (Marketplace Insights, `vente_marketplace`). Une requête par vin
 * suivi × place de marché, au plus `EBAY_MAX_QUERIES` par synchronisation.
 */
export class EbayConnector implements MarketConnector {
  readonly id = 'ebay';
  readonly phase = 'prix' as const;
  private readonly tokens = new EbayTokenProvider();

  isConfigured(): boolean {
    return isEnvConfigured(REQUIRED_ENV);
  }

  missingConfiguration(): string[] {
    return missingEnv(REQUIRED_ENV);
  }

  async fetch(ctx: SyncContext): Promise<ConnectorOutput> {
    const base = envUrl('EBAY_API_URL', 'https://api.ebay.com');
    const marketplaces = envList('EBAY_MARKETPLACES', ['EBAY_FR', 'EBAY_GB', 'EBAY_DE']);
    const categories = envList('EBAY_WINE_CATEGORY_IDS');
    const insights = envValue('EBAY_MARKETPLACE_INSIGHTS') === '1';
    const maxQueries = envInt('EBAY_MAX_QUERIES', 30, 1, 5000);
    const now = ctx.now();
    const rates = await ctx.latestFxRates();

    const pairs: { tracked: TrackedWine; marketplace: string }[] = [];
    const wines = rotateTracked(await ctx.trackedWines(), Math.max(1, Math.floor(maxQueries / marketplaces.length)), now, 360);
    for (const tracked of wines) for (const marketplace of marketplaces) pairs.push({ tracked, marketplace });

    const observations: RawObservation[] = [];
    const rejected: Rejection[] = [];
    let fetched = 0;
    let partial = false;
    const options = { fetch: ctx.fetch, sleep: ctx.sleep, deadline: ctx.deadline, retries: 2 };

    for (const { tracked, marketplace } of pairs) {
      const currency = MARKETPLACE_CURRENCY[marketplace] ?? 'EUR';
      // Seuil 50 € converti dans la devise du site (filtre indicatif, revérifié à l'ingestion).
      const minPrice = Math.floor(MIN_BOTTLE_PRICE_EUR * (rates[currency] ?? 1) * 0.9);
      const q = `${tracked.wineName} ${tracked.vintage === 'NV' ? '' : tracked.vintage}`.trim().slice(0, 100);
      const params = new URLSearchParams({ q, limit: '50', filter: `price:[${minPrice}..],priceCurrency:${currency}` });
      if (categories.length) params.set('category_ids', categories.join(','));
      try {
        const token = await this.tokens.token(BROWSE_SCOPE, ctx.fetch, ctx.sleep, ctx.deadline);
        const page = await requestJson<{ itemSummaries?: EbayItemSummary[] }>(
          `${base}/buy/browse/v1/item_summary/search?${params.toString()}`,
          { headers: { Authorization: `Bearer ${token}`, 'X-EBAY-C-MARKETPLACE-ID': marketplace } },
          options,
        );
        for (const item of page.itemSummaries ?? []) {
          fetched += 1;
          const mapped = mapEbayListing(item, tracked, marketplace, now);
          if ('reason' in mapped) rejected.push(mapped);
          else observations.push(mapped);
        }
        if (insights) {
          const salesToken = await this.tokens.token(INSIGHTS_SCOPE, ctx.fetch, ctx.sleep, ctx.deadline);
          const salesParams = new URLSearchParams({ q, limit: '50' });
          if (categories.length) salesParams.set('category_ids', categories.join(','));
          const sales = await requestJson<{ itemSales?: EbayItemSale[] }>(
            `${base}/buy/marketplace_insights/v1_beta/item_sales/search?${salesParams.toString()}`,
            { headers: { Authorization: `Bearer ${salesToken}`, 'X-EBAY-C-MARKETPLACE-ID': marketplace } },
            options,
          );
          for (const item of sales.itemSales ?? []) {
            fetched += 1;
            const mapped = mapEbaySale(item, tracked, marketplace, now);
            if ('reason' in mapped) rejected.push(mapped);
            else observations.push(mapped);
          }
        }
      } catch (error) {
        if (error instanceof BudgetExceededError) {
          partial = true;
          break;
        }
        if (error instanceof SourceHttpError && (error.status === 401 || error.status === 403)) throw error;
        partial = true;
      }
    }
    return { itemsFetched: fetched, observations, rejected, partial };
  }
}
