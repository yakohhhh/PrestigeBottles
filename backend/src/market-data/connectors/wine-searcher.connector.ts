import { envInt, envUrl, envValue } from '../env';
import { BudgetExceededError, requestJson, SourceHttpError } from '../http';
import { isoDay, normalizeCurrency, titleMatchConfidence } from '../normalize';
import { isEnvConfigured, missingEnv } from '../registry';
import type { ConnectorOutput, MarketConnector, RawObservation, SyncContext, TrackedWine } from '../types';
import { rotateTracked } from './rotation';

const REQUIRED_ENV = ['WINE_SEARCHER_API_KEY'];
const LICENSE = 'Wine-Searcher API (contrat commercial) — prix marchands, pas des ventes conclues';

type Json = Record<string, unknown>;

function pick(source: Json | undefined, keys: string[]): unknown {
  if (!source) return undefined;
  for (const key of keys) if (source[key] !== undefined && source[key] !== null && source[key] !== '') return source[key];
  return undefined;
}

function asNumber(value: unknown): number | null {
  const n = typeof value === 'number' ? value : typeof value === 'string' ? Number(value.replace(/,/g, '')) : NaN;
  return Number.isFinite(n) && n > 0 ? n : null;
}

function asObject(value: unknown): Json | undefined {
  if (Array.isArray(value)) return asObject(value[0]);
  return value && typeof value === 'object' ? (value as Json) : undefined;
}

/**
 * Réponse JSON Wine-Searcher (format `Xformat=J`) → trois observations
 * `prix_marchand` (moyenne, minimum, maximum) avec des clés de
 * déduplication distinctes par jour. Lecture tolérante des noms de champs
 * (`price-average` / `price_average`…), la structure exacte dépendant du
 * contrat API souscrit.
 */
export function mapWineSearcherResponse(
  payload: unknown,
  tracked: TrackedWine,
  now: Date,
  defaultCurrency = 'EUR',
): { observations: RawObservation[]; rejected?: string } {
  const root = asObject(asObject(payload)?.['wine-searcher']) ?? asObject(payload);
  if (!root) return { observations: [], rejected: 'reponse_invalide' };
  const code = pick(root, ['return-code', 'return_code', 'returnCode']);
  if (code !== undefined && String(code) !== '0') return { observations: [], rejected: 'vin_absent_chez_la_source' };
  const details = asObject(pick(root, ['wine-details', 'wine_details', 'wine-detail', 'wine_detail', 'wines'])) ?? root;

  const returnedName = pick(details, ['wine-name', 'wine_name', 'name', 'wine']);
  if (typeof returnedName === 'string' && titleMatchConfidence(tracked.wineName, returnedName) < 0.5) {
    return { observations: [], rejected: 'vin_non_apparie' };
  }
  const currency = normalizeCurrency(pick(details, ['currency-code', 'currency_code', 'currency']) ?? pick(root, ['list-currency-code', 'currency-code', 'currency'])) ?? defaultCurrency;
  const stats: [string, string[]][] = [
    ['avg', ['price-average', 'price_average', 'average-price', 'average_price', 'avg']],
    ['min', ['price-min', 'price_min', 'min-price', 'min_price', 'minimum']],
    ['max', ['price-max', 'price_max', 'max-price', 'max_price', 'maximum']],
  ];
  const day = isoDay(now) ?? '';
  const observations: RawObservation[] = [];
  for (const [stat, keys] of stats) {
    const price = asNumber(pick(details, keys));
    if (!price) continue;
    observations.push({
      wineName: tracked.wineName,
      producer: tracked.producerName,
      vintage: tracked.vintage,
      wineVintageId: tracked.wineVintageId,
      matchConfidence: typeof returnedName === 'string' ? titleMatchConfidence(tracked.wineName, returnedName) : 1,
      kind: 'prix_marchand',
      price,
      currency,
      // Hypothèse documentée : prix ramenés par Wine-Searcher à la bouteille 75 cl.
      format: 'bouteille',
      observedAt: now.toISOString(),
      venue: 'Wine-Searcher',
      externalRef: `${tracked.wineVintageId}:${stat}:${day}`,
      license: LICENSE,
      raw: { stat, returnedName: typeof returnedName === 'string' ? returnedName.slice(0, 200) : null },
    });
  }
  return observations.length ? { observations } : { observations, rejected: 'prix_absent' };
}

/**
 * Connecteur `wine-searcher` : une requête par vin suivi × millésime (au plus
 * `WINE_SEARCHER_MAX_QUERIES` par synchronisation, fenêtre glissante).
 * L'URL exacte vient du contrat « Trade API » (`WINE_SEARCHER_API_URL`).
 */
export class WineSearcherConnector implements MarketConnector {
  readonly id = 'wine-searcher';
  readonly phase = 'prix' as const;

  isConfigured(): boolean {
    return isEnvConfigured(REQUIRED_ENV);
  }

  missingConfiguration(): string[] {
    return missingEnv(REQUIRED_ENV);
  }

  async fetch(ctx: SyncContext): Promise<ConnectorOutput> {
    const key = envValue('WINE_SEARCHER_API_KEY');
    if (!key) throw new Error('WINE_SEARCHER_API_KEY manquante');
    const endpoint = envUrl('WINE_SEARCHER_API_URL', 'https://api.wine-searcher.com/wine-select-api.lml');
    const currency = normalizeCurrency(envValue('WINE_SEARCHER_CURRENCY') ?? 'EUR') ?? 'EUR';
    const now = ctx.now();
    const targets = rotateTracked(await ctx.trackedWines(), envInt('WINE_SEARCHER_MAX_QUERIES', 50, 1, 5000), now);

    const observations: RawObservation[] = [];
    const rejected: { reason: string }[] = [];
    let partial = false;
    let failures = 0;
    for (const tracked of targets) {
      const params = new URLSearchParams({ Xkey: key, Xformat: 'J', Xwinename: tracked.wineName, Xcurrencycode: currency });
      if (tracked.vintage !== 'NV') params.set('Xvintage', tracked.vintage);
      try {
        const payload = await requestJson<unknown>(`${endpoint}?${params.toString()}`, {}, {
          fetch: ctx.fetch,
          sleep: ctx.sleep,
          deadline: ctx.deadline,
          retries: 2,
        });
        const mapped = mapWineSearcherResponse(payload, tracked, now, currency);
        observations.push(...mapped.observations);
        if (mapped.rejected) rejected.push({ reason: mapped.rejected });
      } catch (error) {
        if (error instanceof BudgetExceededError) {
          partial = true;
          break;
        }
        // Clé refusée : inutile d'insister sur les autres vins.
        if (error instanceof SourceHttpError && (error.status === 401 || error.status === 403)) throw error;
        failures += 1;
        partial = true;
        if (failures >= 5) break;
      }
    }
    return { itemsFetched: targets.length, observations, rejected, partial };
  }
}
