import { BadRequestException, ServiceUnavailableException } from '@nestjs/common';
import { looksLikeSpirit } from '../../shared/eligibility';
import type { BarcodeLookupResult } from '../contract';
import { envUrl, envValue } from '../env';
import { defaultSleep, requestJson, SourceHttpError } from '../http';
import { parseVolumeMl } from '../normalize';
import type { FetchLike } from '../types';

interface OffProduct {
  code?: string;
  product_name?: string;
  product_name_fr?: string;
  generic_name_fr?: string;
  brands?: string;
  quantity?: string;
  categories_tags?: string[];
  countries_tags?: string[];
  image_front_url?: string;
}

interface OffResponse {
  status?: number;
  product?: OffProduct;
}

const FIELDS = 'code,product_name,product_name_fr,generic_name_fr,brands,quantity,categories_tags,countries_tags,image_front_url';

/** Code EAN-8 / EAN-13 / UPC-A / GTIN-14, chiffres uniquement. */
export function isValidBarcode(code: string): boolean {
  return /^\d{8}$|^\d{12,14}$/.test(code);
}

/** Fiche Open Food Facts → résultat d'identification (aucun prix). */
export function mapOffProduct(code: string, payload: OffResponse): BarcodeLookupResult {
  const product = payload.status === 1 ? payload.product : undefined;
  if (!product) {
    return { code, found: false, name: null, brand: null, volumeMl: null, categories: [], isWine: false, isSpirit: false, imageUrl: null, source: 'open-food-facts', license: 'ODbL' };
  }
  const name = (product.product_name_fr || product.product_name || product.generic_name_fr || '').trim() || null;
  const categories = (product.categories_tags ?? []).filter((tag) => typeof tag === 'string').slice(0, 30);
  const tags = categories.join(' ');
  const isSpirit = /spirits|spiritueux|whisk|cognac|rum|rhum|vodka|gin|liqueur/.test(tags) || looksLikeSpirit(name ?? '');
  const isWine = !isSpirit && /(^|[:\s-])(wines?|vins?|champagnes?)([\s-]|$)/.test(tags.replace(/en:|fr:/g, ' '));
  const image = product.image_front_url && /^https:\/\//.test(product.image_front_url) ? product.image_front_url : null;
  return {
    code,
    found: true,
    name,
    brand: product.brands?.split(',')[0]?.trim() || null,
    volumeMl: parseVolumeMl(product.quantity),
    categories,
    isWine,
    isSpirit,
    imageUrl: image,
    source: 'open-food-facts',
    license: 'ODbL',
  };
}

/**
 * Identification par code-barres via Open Food Facts (ODbL) lors d'un scan :
 * nom, marque, contenance, catégorie. Jamais de prix, pas de synchronisation.
 */
export class OpenFoodFactsClient {
  constructor(private readonly options: { fetch?: FetchLike; sleep?: (ms: number) => Promise<void> } = {}) {}

  async lookupBarcode(rawCode: string): Promise<BarcodeLookupResult> {
    const code = rawCode.trim();
    if (!isValidBarcode(code)) throw new BadRequestException('Code-barres invalide (8, 12, 13 ou 14 chiffres)');
    const base = envUrl('OPEN_FOOD_FACTS_API_URL', 'https://world.openfoodfacts.org/api/v2');
    const site = envValue('NEXT_PUBLIC_SITE_URL') ?? 'https://github.com/prestigebottles';
    try {
      const payload = await requestJson<OffResponse>(
        `${base}/product/${code}.json?fields=${FIELDS}`,
        // Open Food Facts demande un User-Agent identifiant l'application.
        { headers: { 'User-Agent': envValue('OPEN_FOOD_FACTS_USER_AGENT') ?? `PrestigeBottles/1.0 (${site})` } },
        { fetch: this.options.fetch ?? ((input, init) => fetch(input, init)), sleep: this.options.sleep ?? defaultSleep, timeoutMs: 8_000, retries: 1 },
      );
      return mapOffProduct(code, payload);
    } catch (error) {
      if (error instanceof SourceHttpError && error.status === 404) return mapOffProduct(code, {});
      throw new ServiceUnavailableException('Open Food Facts momentanément indisponible');
    }
  }
}
