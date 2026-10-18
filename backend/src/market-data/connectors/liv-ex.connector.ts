import { formatFromVolume } from '../../shared/eligibility';
import { envInt, envUrl, envValue } from '../env';
import { BudgetExceededError, requestJson } from '../http';
import { isoDay, normalizeCurrency } from '../normalize';
import { isEnvConfigured, missingEnv } from '../registry';
import type { ConnectorOutput, MarketConnector, RawObservation, SyncContext, TrackedWine } from '../types';

const REQUIRED_ENV = ['LIVEX_CLIENT_KEY', 'LIVEX_CLIENT_SECRET'];
const LICENSE = 'Liv-ex Price Data API (adhésion et contrat de licence)';

type Json = Record<string, unknown>;

/**
 * LWIN-18 = LWIN-11 + taille de caisse (2 chiffres) + contenance en ml
 * (5 chiffres) : « 101278120050600750 » → 6 × 75 cl.
 */
export function parseLwin18(code: string): { lwin11: string; caseSize: number; bottleMl: number } | null {
  if (!/^\d{18}$/.test(code)) return null;
  const caseSize = Number(code.slice(11, 13));
  const bottleMl = Number(code.slice(13));
  if (caseSize < 1 || bottleMl < 187 || bottleMl > 30_000) return null;
  return { lwin11: code.slice(0, 11), caseSize, bottleMl };
}

function num(value: unknown): number | null {
  if (value && typeof value === 'object') return num((value as Json).price ?? (value as Json).value);
  const n = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN;
  return Number.isFinite(n) && n > 0 ? n : null;
}

function field(item: Json, keys: string[]): unknown {
  for (const key of keys) if (item[key] !== undefined && item[key] !== null && item[key] !== '') return item[key];
  return undefined;
}

/**
 * Cotation Liv-ex → observations par bouteille. Hypothèse documentée : les
 * prix Liv-ex sont exprimés par caisse (12 × 75 cl par défaut) ; la taille
 * de caisse et la contenance sont lues dans la réponse (`caseSize`,
 * `bottleSize`, ou le LWIN-18), sinon `LIVEX_DEFAULT_CASE_SIZE`.
 */
export function mapLivexItem(item: Json, tracked: TrackedWine | undefined, now: Date, defaultCaseSize = 12): RawObservation[] {
  const code = String(field(item, ['lwin18', 'lwin', 'LWIN', 'lwin11', 'lwin16']) ?? '').trim();
  const fromCode = parseLwin18(code);
  const lwin11 = fromCode?.lwin11 ?? (/^\d{11}/.test(code) ? code.slice(0, 11) : null);
  if (!lwin11 || !tracked) return [];

  const caseSize = num(field(item, ['caseSize', 'case_size', 'packSize', 'pack_size', 'unitSize'])) ?? fromCode?.caseSize ?? defaultCaseSize;
  let bottleMl = num(field(item, ['bottleSize', 'bottle_size', 'bottleSizeMl', 'volume'])) ?? fromCode?.bottleMl ?? 750;
  if (bottleMl < 187) bottleMl *= 10; // contenance exprimée en cl
  const currency = normalizeCurrency(field(item, ['currency', 'currencyCode'])) ?? 'GBP';
  const format = formatFromVolume(bottleMl);
  const day = isoDay(now) ?? '';
  const ref = fromCode ? code : lwin11;
  const base = {
    wineName: tracked.wineName,
    producer: tracked.producerName,
    vintage: tracked.vintage,
    wineVintageId: tracked.wineVintageId,
    matchConfidence: 1,
    currency,
    format,
    volumeMl: bottleMl,
    venue: 'Liv-ex',
    lwin: lwin11,
    license: LICENSE,
  };
  const out: RawObservation[] = [];

  const lastTrade = field(item, ['lastTrade', 'last_trade', 'lastTradePrice']);
  const tradePrice = num(lastTrade);
  const tradeDate = String(
    (lastTrade && typeof lastTrade === 'object' ? (lastTrade as Json).date : undefined) ?? field(item, ['lastTradeDate', 'last_trade_date']) ?? '',
  );
  const tradeDay = isoDay(tradeDate);
  if (tradePrice && tradeDay) {
    out.push({
      ...base,
      kind: 'transaction_bourse',
      price: tradePrice / caseSize,
      lotQuantity: caseSize,
      observedAt: new Date(tradeDate).toISOString(),
      externalRef: `${ref}:transaction:${tradeDay}:${tradePrice}`,
      raw: { casePrice: tradePrice, caseSize, bottleMl },
    });
  }
  const bid = num(field(item, ['bestBid', 'best_bid', 'bid', 'bestBidPrice']));
  if (bid) {
    out.push({
      ...base,
      kind: 'demande_bourse',
      price: bid / caseSize,
      lotQuantity: caseSize,
      observedAt: now.toISOString(),
      externalRef: `${ref}:demande:${day}`,
      raw: { casePrice: bid, caseSize, bottleMl },
    });
  }
  const offer = num(field(item, ['bestOffer', 'best_offer', 'offer', 'bestOfferPrice']));
  if (offer) {
    out.push({
      ...base,
      kind: 'offre_bourse',
      price: offer / caseSize,
      lotQuantity: caseSize,
      observedAt: now.toISOString(),
      externalRef: `${ref}:offre:${day}`,
      raw: { casePrice: offer, caseSize, bottleMl },
    });
  }
  return out;
}

function itemsOf(payload: unknown): Json[] {
  if (Array.isArray(payload)) return payload.filter((i): i is Json => Boolean(i) && typeof i === 'object');
  if (!payload || typeof payload !== 'object') return [];
  const root = payload as Json;
  for (const key of ['priceData', 'prices', 'data', 'items', 'results']) {
    if (Array.isArray(root[key])) return itemsOf(root[key]);
  }
  return [];
}

/**
 * Connecteur `liv-ex` : Price Data API (en-têtes `CLIENT_KEY`,
 * `CLIENT_SECRET`), interrogée par lots de LWIN-11 des millésimes suivis.
 * Chemin et lots surchargeables (`LIVEX_PRICE_DATA_PATH`, `LIVEX_BATCH_SIZE`).
 */
export class LivexConnector implements MarketConnector {
  readonly id = 'liv-ex';
  readonly phase = 'prix' as const;

  isConfigured(): boolean {
    return isEnvConfigured(REQUIRED_ENV);
  }

  missingConfiguration(): string[] {
    return missingEnv(REQUIRED_ENV);
  }

  async fetch(ctx: SyncContext): Promise<ConnectorOutput> {
    const clientKey = envValue('LIVEX_CLIENT_KEY');
    const clientSecret = envValue('LIVEX_CLIENT_SECRET');
    if (!clientKey || !clientSecret) throw new Error('Identifiants Liv-ex manquants');
    const url = `${envUrl('LIVEX_API_URL', 'https://api.liv-ex.com')}${envValue('LIVEX_PRICE_DATA_PATH') ?? '/data/v1/priceData'}`;
    const batchSize = envInt('LIVEX_BATCH_SIZE', 50, 1, 500);
    const defaultCaseSize = envInt('LIVEX_DEFAULT_CASE_SIZE', 12, 1, 24);
    const currency = (envValue('LIVEX_CURRENCY') ?? 'gbp').toLowerCase();
    const now = ctx.now();

    const tracked = (await ctx.trackedWines()).filter((t) => t.lwin11);
    const byLwin = new Map(tracked.map((t) => [t.lwin11 as string, t]));
    const lwins = [...byLwin.keys()];
    const observations: RawObservation[] = [];
    let fetched = 0;
    let partial = false;

    for (let i = 0; i < lwins.length; i += batchSize) {
      try {
        const payload = await requestJson<unknown>(
          url,
          {
            method: 'POST',
            headers: { CLIENT_KEY: clientKey, CLIENT_SECRET: clientSecret, 'Content-Type': 'application/json' },
            body: JSON.stringify({ lwin: lwins.slice(i, i + batchSize), currency }),
          },
          { fetch: ctx.fetch, sleep: ctx.sleep, deadline: ctx.deadline, retries: 2 },
        );
        for (const item of itemsOf(payload)) {
          fetched += 1;
          const code = String(field(item, ['lwin18', 'lwin', 'LWIN', 'lwin11', 'lwin16']) ?? '').slice(0, 11);
          observations.push(...mapLivexItem(item, byLwin.get(code), now, defaultCaseSize));
        }
      } catch (error) {
        if (error instanceof BudgetExceededError) {
          partial = true;
          break;
        }
        throw error;
      }
    }
    return { itemsFetched: fetched, observations, partial };
  }
}
