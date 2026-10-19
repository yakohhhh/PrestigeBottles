import { MIN_BOTTLE_PRICE_EUR } from '../../shared/eligibility';
import { brandFromProduct, classifyBarcodeProduct } from '../barcode-product';
import { envInt, envList, envUrl, envValue } from '../env';
import { BudgetExceededError, RateLimiter, requestJson, safeErrorMessage } from '../http';
import { normalizeBarcode } from '../matcher';
import { normalizeCountry, normalizeCurrency, parseVolumeMl, vintageFromTitle } from '../normalize';
import type { BarcodeProductRecord, ConnectorOutput, MarketConnector, RawObservation, SyncContext } from '../types';

export const OPEN_PRICES_SOURCE_ID = 'open-prices';
export const OPEN_PRICES_LICENSE = 'ODbL — Open Prices (Open Food Facts)';

/**
 * Catégories interrogées séparément (un produit mal catégorisé peut manquer
 * `en:wines`), dédoublonnées par identifiant de prix.
 */
export const OPEN_PRICES_CATEGORIES = ['en:wines', 'en:champagnes', 'en:sparkling-wines', 'en:red-wines', 'en:white-wines', 'en:rose-wines'];

/** Taille de page maximale acceptée par l'API (au-delà, elle renvoie 100). */
export const OPEN_PRICES_PAGE_SIZE = 100;

/**
 * Seuil bas de la requête, toutes devises : une demi-bouteille à 25 € vaut
 * 50 € les 75 cl. Le seuil réel (50 € / 75 cl) est appliqué après
 * conversion BCE et ramené à la contenance, ici puis à l'ingestion.
 */
export const DEFAULT_QUERY_MIN_PRICE = 20;

interface OpenPricesProduct {
  code?: string | null;
  product_name?: string | null;
  brands?: string | null;
  product_quantity?: number | string | null;
  product_quantity_unit?: string | null;
  quantity?: string | null;
  categories_tags?: string[] | null;
}

interface OpenPricesLocation {
  osm_name?: string | null;
  osm_brand?: string | null;
  osm_address_country_code?: string | null;
  website_url?: string | null;
}

export interface OpenPricesItem {
  id: number;
  type?: string | null;
  product_code?: string | null;
  /** Libellé du ticket / de l'étiquette (« LAURENT PERRIER CUVEE RSE 75CL »). */
  product_name?: string | null;
  price?: number | string | null;
  price_is_discounted?: boolean | null;
  price_without_discount?: number | string | null;
  price_per?: string | null;
  currency?: string | null;
  date?: string | null;
  duplicate_of?: number | null;
  product?: OpenPricesProduct | null;
  location?: OpenPricesLocation | null;
  proof?: { type?: string | null } | null;
}

export interface OpenPricesPage {
  items?: OpenPricesItem[];
  page?: number;
  pages?: number;
  total?: number;
  size?: number;
}

/** Contenance en ml : quantité structurée du produit, sinon libellés (« 75 cl »). */
export function volumeFromProduct(product: OpenPricesProduct, receiptLabel?: string | null): number | null {
  const amount = Number(product.product_quantity);
  if (Number.isFinite(amount) && amount > 0) {
    const unit = (product.product_quantity_unit ?? '').trim().toLowerCase();
    // Open Food Facts renseigne parfois les vins en grammes : densité ≈ 1.
    const ml = unit === 'cl' ? amount * 10 : unit === 'l' ? amount * 1000 : ['ml', 'g', ''].includes(unit) ? amount : NaN;
    if (Number.isFinite(ml) && ml >= 187 && ml <= 30_000) return Math.round(ml);
  }
  return parseVolumeMl(product.quantity) ?? parseVolumeMl(receiptLabel ?? null);
}

export interface OpenPricesMapping {
  observations: RawObservation[];
  products: BarcodeProductRecord[];
  rejected: { reason: string; detail?: string }[];
}

/**
 * Prix Open Prices → observations `prix_marchand` (prix relevé en rayon ou
 * sur ticket : contexte marchand, JAMAIS une vente conclue) et produits à
 * code-barres pour le référentiel. Vins et champagnes uniquement (catégories),
 * ≥ 50 € l'équivalent 75 cl quand le taux de change est connu.
 */
export function mapOpenPricesItems(items: OpenPricesItem[], fxRates: Record<string, number> = { EUR: 1 }): OpenPricesMapping {
  const observations: RawObservation[] = [];
  const products = new Map<string, BarcodeProductRecord>();
  const rejected: { reason: string; detail?: string }[] = [];
  const seen = new Set<number>();

  for (const item of items) {
    if (!item || typeof item.id !== 'number' || seen.has(item.id)) continue;
    seen.add(item.id);
    const reject = (reason: string) => rejected.push({ reason, detail: `prix ${item.id}` });

    // Prix au kilo / au litre d'une catégorie sans code-barres : inexploitable.
    if ((item.type && item.type !== 'PRODUCT') || (item.price_per && item.price_per !== 'UNIT')) {
      reject('prix_sans_produit');
      continue;
    }
    if (item.duplicate_of) {
      reject('doublon_source');
      continue;
    }
    const product = item.product ?? {};
    const barcode = normalizeBarcode(product.code ?? item.product_code ?? null);
    if (!barcode) {
      reject('code_barres_invalide');
      continue;
    }
    const categories = (product.categories_tags ?? []).filter((tag): tag is string => typeof tag === 'string').slice(0, 60);
    const productName = (product.product_name ?? '').trim() || (item.product_name ?? '').trim();
    const classification = classifyBarcodeProduct(categories, `${productName} ${item.product_name ?? ''}`);
    if (classification.isExcluded) {
      reject('spiritueux');
      continue;
    }
    if (!classification.isWine) {
      reject('hors_perimetre');
      continue;
    }
    if (!productName) {
      reject('ligne_invalide');
      continue;
    }

    const price = Number(item.price);
    const currency = normalizeCurrency(item.currency);
    const date = typeof item.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(item.date) ? item.date : null;
    if (!Number.isFinite(price) || price <= 0) {
      reject('prix_invalide');
      continue;
    }
    if (!currency) {
      reject('devise_invalide');
      continue;
    }
    if (!date) {
      reject('date_invalide');
      continue;
    }
    const volumeMl = volumeFromProduct(product, item.product_name);
    if (!volumeMl) {
      // Sans contenance, l'équivalent 75 cl (et donc le seuil de 50 €) est inconnu.
      reject('contenance_inconnue');
      continue;
    }
    const rate = fxRates[currency];
    if (rate && (price / rate) * (750 / volumeMl) < MIN_BOTTLE_PRICE_EUR) {
      reject('prix_inferieur_seuil');
      continue;
    }

    const brand = brandFromProduct(product.brands);
    const location = item.location ?? {};
    const venue = (location.osm_name ?? location.osm_brand ?? '').trim() || null;
    observations.push({
      wineName: productName,
      producer: brand,
      // Les fiches produit portent rarement le millésime : « NV » par défaut (voir docs).
      vintage: vintageFromTitle(`${productName} ${item.product_name ?? ''}`) ?? 'NV',
      wineType: classification.wineType,
      kind: 'prix_marchand',
      price,
      currency,
      volumeMl,
      lotQuantity: 1,
      observedAt: `${date}T00:00:00.000Z`,
      country: normalizeCountry(location.osm_address_country_code ?? null),
      venue: venue?.slice(0, 200) ?? null,
      url: `https://prices.openfoodfacts.org/prices/${item.id}`,
      externalRef: String(item.id),
      license: OPEN_PRICES_LICENSE,
      barcode,
      raw: {
        priceId: item.id,
        barcode,
        receiptLabel: item.product_name ?? null,
        proofType: item.proof?.type ?? null,
        // Prix promotionnel conservé, signalé pour l'audit.
        discounted: item.price_is_discounted === true,
        priceWithoutDiscount: item.price_without_discount ?? null,
        storeBrand: location.osm_brand ?? null,
      },
    });
    if (brand && !products.has(barcode)) {
      products.set(barcode, { barcode, productName, brand, categories, volumeMl, source: OPEN_PRICES_SOURCE_ID });
    }
  }
  return { observations, products: [...products.values()], rejected };
}

/**
 * Connecteur `open-prices` : base ouverte de prix relevés par les
 * contributeurs d'Open Food Facts (étiquettes en rayon, tickets de caisse),
 * API publique sans clé, données ODbL. Toujours configuré.
 */
export class OpenPricesConnector implements MarketConnector {
  readonly id = OPEN_PRICES_SOURCE_ID;
  readonly phase = 'prix' as const;

  isConfigured(): boolean {
    return true;
  }

  missingConfiguration(): string[] {
    return [];
  }

  async fetch(ctx: SyncContext): Promise<ConnectorOutput> {
    const base = envUrl('OPEN_PRICES_API_URL', 'https://prices.openfoodfacts.org/api/v1');
    const categories = envList('OPEN_PRICES_CATEGORIES', OPEN_PRICES_CATEGORIES);
    const maxPages = envInt('OPEN_PRICES_MAX_PAGES', 10, 1, 200);
    const minPrice = envInt('OPEN_PRICES_QUERY_MIN_PRICE', DEFAULT_QUERY_MIN_PRICE, 1, 10_000);
    const site = envValue('NEXT_PUBLIC_SITE_URL') ?? 'https://github.com/prestigebottles';
    // Open Food Facts demande un User-Agent identifiant l'application et un contact.
    const userAgent = envValue('OPEN_PRICES_USER_AGENT') ?? `PrestigeBottles/1.0 (${site}; cotes vins et champagnes)`;
    const limiter = new RateLimiter(envInt('OPEN_PRICES_MIN_INTERVAL_MS', 1_000, 0, 60_000));

    const items = new Map<number, OpenPricesItem>();
    const warnings: string[] = [];
    let partial = false;
    let failures = 0;
    let firstError: unknown = null;

    outer: for (const category of categories) {
      for (let page = 1; page <= maxPages; page += 1) {
        const params = new URLSearchParams({
          product__categories_tags__contains: category,
          price__gte: String(minPrice),
          order_by: '-date',
          size: String(OPEN_PRICES_PAGE_SIZE),
          page: String(page),
        });
        let payload: OpenPricesPage;
        try {
          await limiter.wait(ctx.sleep, ctx.deadline);
          payload = await requestJson<OpenPricesPage>(
            `${base}/prices?${params.toString()}`,
            { headers: { 'User-Agent': userAgent } },
            { fetch: ctx.fetch, sleep: ctx.sleep, deadline: ctx.deadline, timeoutMs: 20_000, retries: 2, backoffMs: 1_000 },
          );
        } catch (error) {
          if (error instanceof BudgetExceededError) {
            partial = true;
            warnings.push('Budget de temps atteint : collecte Open Prices incomplète');
            break outer;
          }
          failures += 1;
          firstError ??= error;
          warnings.push(`${category} : ${safeErrorMessage(error)}`);
          partial = true;
          break;
        }
        for (const item of payload.items ?? []) if (typeof item?.id === 'number') items.set(item.id, item);
        const pages = Number(payload.pages ?? 1);
        if (!payload.items?.length || page >= pages) break;
        if (page === maxPages && pages > maxPages) {
          partial = true;
          warnings.push(`${category} : ${pages} pages, limite OPEN_PRICES_MAX_PAGES=${maxPages}`);
        }
      }
    }
    if (failures === categories.length && firstError) throw firstError;

    const mapped = mapOpenPricesItems([...items.values()], await ctx.latestFxRates());
    return {
      itemsFetched: items.size,
      observations: mapped.observations,
      barcodeProducts: mapped.products,
      rejected: mapped.rejected,
      partial,
      warnings: warnings.length ? warnings : undefined,
    };
  }
}
