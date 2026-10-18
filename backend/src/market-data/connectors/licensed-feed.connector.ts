import { envValue } from '../env';
import { requestWithRetry } from '../http';
import { parseTemplateCsv, parseTemplateJson } from '../import-template';
import { isEnvConfigured, missingEnv, sourceDefinition, type SourceDefinition } from '../registry';
import type { ConnectorOutput, MarketConnector, SyncContext } from '../types';

/** Sources d'enchères servies par un flux licencié au format modèle. */
export const LICENSED_FEED_SOURCES = [
  'idealwine',
  'sothebys',
  'christies',
  'acker',
  'zachys',
  'hart-davis-hart',
  'bonhams',
  'baghera',
  'drouot',
  'winebid',
] as const;

/** Préfixe des variables (`HDH` pour `HDH_FEED_URL`), lu dans le registre des sources. */
export function feedPrefix(source: SourceDefinition): string {
  const urlVar = source.requiredEnv.find((name) => name.endsWith('_FEED_URL'));
  if (!urlVar) throw new Error(`Source ${source.id} sans variable *_FEED_URL`);
  return urlVar.slice(0, -'_FEED_URL'.length);
}

/**
 * Flux licencié d'une maison de ventes (accord écrit, jamais de scraping) :
 * `GET <PREFIX>_FEED_URL` avec `Authorization: Bearer <PREFIX>_FEED_TOKEN`,
 * au format modèle (tableau JSON d'ImportRow ou CSV aux en-têtes du gabarit
 * `docs/templates/market-observations.csv`).
 */
export class LicensedFeedConnector implements MarketConnector {
  readonly phase = 'prix' as const;
  private readonly source: SourceDefinition;

  constructor(readonly id: string) {
    const source = sourceDefinition(id);
    if (!source || source.access !== 'licence') throw new Error(`Source licenciée inconnue : ${id}`);
    this.source = source;
  }

  isConfigured(): boolean {
    return isEnvConfigured(this.source.requiredEnv);
  }

  missingConfiguration(): string[] {
    return missingEnv(this.source.requiredEnv);
  }

  async fetch(ctx: SyncContext): Promise<ConnectorOutput> {
    const prefix = feedPrefix(this.source);
    const url = envValue(`${prefix}_FEED_URL`);
    const token = envValue(`${prefix}_FEED_TOKEN`);
    if (!url || !token) throw new Error(`Variables ${prefix}_FEED_URL / ${prefix}_FEED_TOKEN manquantes`);
    if (!/^https:\/\//.test(url)) throw new Error(`${prefix}_FEED_URL doit être une URL https`);

    const response = await requestWithRetry(
      url,
      { headers: { Authorization: `Bearer ${token}`, Accept: 'application/json, text/csv;q=0.9' } },
      { fetch: ctx.fetch, sleep: ctx.sleep, deadline: ctx.deadline, timeoutMs: 30_000, retries: 2 },
    );
    const body = await response.text();
    const contentType = response.headers.get('content-type') ?? '';
    const looksJson = /json/i.test(contentType) || /^\s*[[{]/.test(body);
    const options = { allowedKinds: this.source.produces, now: ctx.now(), defaultVenue: this.source.name };
    const parsed = looksJson ? parseTemplateJson(body, options) : parseTemplateCsv(body, options);
    return {
      itemsFetched: parsed.total,
      observations: parsed.observations,
      rejected: parsed.errors.map((error) => ({ reason: 'ligne_invalide', detail: error.reason, line: error.line })),
    };
  }
}
