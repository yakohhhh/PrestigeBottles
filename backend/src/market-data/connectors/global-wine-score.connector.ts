import { envInt, envUrl, envValue } from '../env';
import { BudgetExceededError, RateLimiter, requestJson } from '../http';
import { parseVintage } from '../normalize';
import { isEnvConfigured, missingEnv } from '../registry';
import type { ConnectorOutput, CriticScoreRecord, MarketConnector, SyncContext } from '../types';

const REQUIRED_ENV = ['GLOBAL_WINE_SCORE_TOKEN'];
/** Plan d'API GlobalWineScore : 10 requêtes / minute au plus. */
const MIN_INTERVAL_MS = 6_000;

interface GwsResult {
  wine?: string;
  vintage?: string | number;
  score?: number | string;
  lwin?: number | string | null;
  lwin_11?: number | string | null;
}

interface GwsPage {
  next?: string | null;
  results?: GwsResult[];
}

function digits(value: unknown, length: number): string | null {
  if (value === null || value === undefined) return null;
  const text = String(value).trim();
  return new RegExp(`^\\d{${length}}$`).test(text) ? text : null;
}

/** Page de résultats GWS → notes à rattacher aux millésimes. */
export function mapGwsResults(results: GwsResult[], now: Date = new Date()): CriticScoreRecord[] {
  const out: CriticScoreRecord[] = [];
  for (const result of results) {
    const wineName = result.wine?.trim();
    const vintage = parseVintage(result.vintage, now);
    const score = Number(result.score);
    if (!wineName || !vintage || !Number.isFinite(score) || score < 0 || score > 100) continue;
    out.push({
      wineName,
      vintage,
      score,
      lwin7: digits(result.lwin, 7),
      lwin11: digits(result.lwin_11, 11),
      source: 'GlobalWineScore',
    });
  }
  return out;
}

/**
 * Connecteur `global-wine-score` : dernières notes agrégées (jeton
 * `GLOBAL_WINE_SCORE_TOKEN`, en-tête `Authorization: Token …`), paginées,
 * au plus `GWS_MAX_PAGES` pages par synchronisation → `wine_vintages.critic_score`.
 */
export class GlobalWineScoreConnector implements MarketConnector {
  readonly id = 'global-wine-score';
  readonly phase = 'notes' as const;

  isConfigured(): boolean {
    return isEnvConfigured(REQUIRED_ENV);
  }

  missingConfiguration(): string[] {
    return missingEnv(REQUIRED_ENV);
  }

  async fetch(ctx: SyncContext): Promise<ConnectorOutput> {
    const token = envValue('GLOBAL_WINE_SCORE_TOKEN');
    if (!token) throw new Error('GLOBAL_WINE_SCORE_TOKEN manquant');
    const base = envUrl('GLOBAL_WINE_SCORE_API_URL', 'https://api.globalwinescore.com');
    const maxPages = envInt('GWS_MAX_PAGES', 5, 1, 100);
    const limiter = new RateLimiter(MIN_INTERVAL_MS);
    const scores: CriticScoreRecord[] = [];
    let url: string | null = `${base}/globalwinescores/latest/?limit=100&ordering=-date`;
    let fetched = 0;
    let partial = false;

    for (let page = 0; url && page < maxPages; page += 1) {
      try {
        await limiter.wait(ctx.sleep, ctx.deadline);
        const body: GwsPage = await requestJson<GwsPage>(
          url,
          { headers: { Authorization: `Token ${token}` } },
          { fetch: ctx.fetch, sleep: ctx.sleep, deadline: ctx.deadline, retries: 2, backoffMs: MIN_INTERVAL_MS },
        );
        const results = body.results ?? [];
        fetched += results.length;
        scores.push(...mapGwsResults(results, ctx.now()));
        // Pagination absolue renvoyée par l'API : on reste sur le même hôte.
        url = body.next && body.next.startsWith(base) ? body.next : null;
      } catch (error) {
        if (error instanceof BudgetExceededError && scores.length) {
          partial = true;
          break;
        }
        throw error;
      }
    }
    return { itemsFetched: fetched, criticScores: scores, partial };
  }
}
