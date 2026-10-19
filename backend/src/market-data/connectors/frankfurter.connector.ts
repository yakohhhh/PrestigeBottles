import { envUrl } from '../env';
import { defaultSleep, requestJson } from '../http';
import type { ConnectorOutput, FetchLike, FxRateRecord, MarketConnector, SyncContext } from '../types';

/** Devises des marchés du vin suivies (BCE). */
export const FX_CURRENCIES = ['USD', 'GBP', 'CHF', 'HKD', 'SGD', 'JPY', 'AUD', 'CAD', 'CNY'] as const;

const SOURCE_LABEL = 'BCE via Frankfurter';

interface FrankfurterResponse {
  base?: string;
  date?: string;
  rates?: Record<string, number>;
}

export function frankfurterBaseUrl(): string {
  return envUrl('FRANKFURTER_API_URL', 'https://api.frankfurter.dev/v1');
}

/** Série Frankfurter `/{début}..{fin}` : un jeu de taux par jour ouvré BCE. */
interface FrankfurterSeriesResponse {
  base?: string;
  rates?: Record<string, Record<string, number>>;
}

/** Réponse Frankfurter (base EUR) → taux à stocker dans `fx_rates`. */
export function mapFrankfurterRates(payload: FrankfurterResponse): FxRateRecord[] {
  if (!payload?.date || !/^\d{4}-\d{2}-\d{2}$/.test(payload.date) || (payload.base && payload.base !== 'EUR')) return [];
  return Object.entries(payload.rates ?? {})
    .filter(([currency, rate]) => /^[A-Z]{3}$/.test(currency) && typeof rate === 'number' && rate > 0)
    .map(([currency, rate]) => ({ currency, date: payload.date as string, ratePerEur: rate, source: SOURCE_LABEL }));
}

/** Série Frankfurter (base EUR) → taux par jour, au même format que `mapFrankfurterRates`. */
export function mapFrankfurterSeries(payload: FrankfurterSeriesResponse): FxRateRecord[] {
  if (!payload?.rates || typeof payload.rates !== 'object' || (payload.base && payload.base !== 'EUR')) return [];
  return Object.entries(payload.rates).flatMap(([date, rates]) =>
    rates && typeof rates === 'object' ? mapFrankfurterRates({ base: 'EUR', date, rates }) : [],
  );
}

/** Client Frankfurter (taux de référence BCE, API publique sans clé). */
export class FrankfurterClient {
  constructor(
    private readonly options: { fetch?: FetchLike; sleep?: (ms: number) => Promise<void> } = {},
  ) {}

  private async get(path: string, symbols: readonly string[], deadline?: number): Promise<FxRateRecord[]> {
    const url = `${frankfurterBaseUrl()}/${path}?base=EUR&symbols=${symbols.join(',')}`;
    const payload = await requestJson<FrankfurterResponse>(url, {}, {
      fetch: this.options.fetch ?? ((input, init) => fetch(input, init)),
      sleep: this.options.sleep ?? defaultSleep,
      deadline,
      timeoutMs: 10_000,
      retries: 2,
    });
    return mapFrankfurterRates(payload);
  }

  latest(symbols: readonly string[] = FX_CURRENCIES, deadline?: number): Promise<FxRateRecord[]> {
    return this.get('latest', symbols, deadline);
  }

  /** Taux du jour ouvré BCE le plus proche à cette date (ou avant). */
  historical(day: string, symbols: readonly string[] = FX_CURRENCIES, deadline?: number): Promise<FxRateRecord[]> {
    const wanted = [...new Set([...symbols, ...FX_CURRENCIES])];
    return this.get(day, wanted, deadline);
  }

  /**
   * Taux de chaque jour ouvré BCE entre deux dates (AAAA-MM-JJ, incluses) :
   * une seule requête `/{début}..{fin}` au lieu d'une par date d'observation.
   */
  async series(start: string, end: string, symbols: readonly string[], deadline?: number): Promise<FxRateRecord[]> {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end) || start > end || symbols.length === 0) return [];
    const url = `${frankfurterBaseUrl()}/${start}..${end}?base=EUR&symbols=${symbols.join(',')}`;
    const payload = await requestJson<FrankfurterSeriesResponse>(url, {}, {
      fetch: this.options.fetch ?? ((input, init) => fetch(input, init)),
      sleep: this.options.sleep ?? defaultSleep,
      deadline,
      timeoutMs: 20_000,
      retries: 2,
    });
    return mapFrankfurterSeries(payload);
  }
}

/** Connecteur `frankfurter-bce` : derniers taux BCE → `fx_rates`. Toujours configuré. */
export class FrankfurterConnector implements MarketConnector {
  readonly id = 'frankfurter-bce';
  readonly phase = 'change' as const;

  isConfigured(): boolean {
    return true;
  }

  missingConfiguration(): string[] {
    return [];
  }

  async fetch(ctx: SyncContext): Promise<ConnectorOutput> {
    const client = new FrankfurterClient({ fetch: ctx.fetch, sleep: ctx.sleep });
    const fxRates = await client.latest(FX_CURRENCIES, ctx.deadline);
    return { itemsFetched: fxRates.length, fxRates };
  }
}
