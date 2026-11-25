import type { FetchLike } from './types';

/** Erreur HTTP d'une source : statut + URL expurgée, jamais d'en-têtes ni de secret. */
export class SourceHttpError extends Error {
  constructor(
    readonly status: number,
    readonly url: string,
    message?: string,
  ) {
    super(message ?? `HTTP ${status} sur ${url}`);
    this.name = 'SourceHttpError';
  }
}

/** Délai dépassé avant la fin de la collecte (budget serverless). */
export class BudgetExceededError extends Error {
  constructor() {
    super('Budget de temps de la synchronisation atteint');
    this.name = 'BudgetExceededError';
  }
}

/**
 * URL réduite à son origine (#253) : ni identifiants (`user:pass@`), ni chemin,
 * ni query (`sig=`…). Un flux sous contrat a souvent une adresse signée.
 */
export function redactUrl(url: string): string {
  try {
    const parsed = new URL(url);
    return `${parsed.protocol}//${parsed.host}`;
  } catch {
    return '[url invalide]';
  }
}

const URL_IN_TEXT = /\b[a-z][a-z0-9+.-]*:\/\/[^\s"'<>]+/gi;

/** Masque toute URL d'un texte (message d'erreur, avertissement de connecteur). */
export function redactUrls(text: string): string {
  return text.replace(URL_IN_TEXT, (url) => redactUrl(url));
}

export interface RequestOptions {
  fetch: FetchLike;
  sleep: (ms: number) => Promise<void>;
  /** Échéance absolue (epoch ms) de la synchronisation. */
  deadline?: number;
  timeoutMs?: number;
  retries?: number;
  /** Délai initial de la temporisation exponentielle. */
  backoffMs?: number;
}

function retryAfterMs(response: Response): number | null {
  const header = response.headers.get('retry-after');
  if (!header) return null;
  const seconds = Number(header);
  if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000);
  const date = Date.parse(header);
  return Number.isFinite(date) ? Math.max(0, date - Date.now()) : null;
}

/**
 * Requête HTTP avec délai maximal, nouvelles tentatives sur 429 / 5xx /
 * erreur réseau (temporisation exponentielle, `Retry-After` respecté, plafonné
 * à 30 s) et arrêt net si l'échéance globale serait dépassée.
 */
export async function requestWithRetry(url: string, init: RequestInit, options: RequestOptions): Promise<Response> {
  const retries = options.retries ?? 3;
  const timeoutMs = options.timeoutMs ?? 15_000;
  let backoff = options.backoffMs ?? 500;
  let lastError: unknown;

  for (let attempt = 0; attempt <= retries; attempt += 1) {
    const remaining = options.deadline ? options.deadline - Date.now() : timeoutMs;
    if (remaining <= 250) throw new BudgetExceededError();
    let response: Response;
    try {
      response = await options.fetch(url, {
        ...init,
        cache: 'no-store',
        signal: AbortSignal.timeout(Math.min(timeoutMs, remaining)),
      });
    } catch (error) {
      lastError = error;
      if (attempt === retries) break;
      await waitBeforeRetry(backoff, options);
      backoff *= 2;
      continue;
    }

    if (response.ok) return response;
    const retryable = response.status === 429 || response.status >= 500;
    if (!retryable || attempt === retries) {
      // Le corps n'est pas relu : il pourrait contenir des données de compte.
      throw new SourceHttpError(response.status, redactUrl(url));
    }
    lastError = new SourceHttpError(response.status, redactUrl(url));
    await waitBeforeRetry(Math.min(30_000, retryAfterMs(response) ?? backoff), options);
    backoff *= 2;
  }

  if (lastError instanceof SourceHttpError) throw lastError;
  const reason = lastError instanceof Error && lastError.name === 'TimeoutError' ? 'délai dépassé' : 'erreur réseau';
  throw new SourceHttpError(0, redactUrl(url), `${reason} sur ${redactUrl(url)}`);
}

async function waitBeforeRetry(ms: number, options: RequestOptions): Promise<void> {
  if (options.deadline && Date.now() + ms > options.deadline - 250) throw new BudgetExceededError();
  await options.sleep(ms);
}

export async function requestJson<T>(url: string, init: RequestInit, options: RequestOptions): Promise<T> {
  const response = await requestWithRetry(url, { ...init, headers: { Accept: 'application/json', ...headersOf(init) } }, options);
  try {
    return (await response.json()) as T;
  } catch {
    throw new SourceHttpError(response.status, redactUrl(url), `Réponse JSON invalide sur ${redactUrl(url)}`);
  }
}

function headersOf(init: RequestInit): Record<string, string> {
  if (!init.headers) return {};
  if (init.headers instanceof Headers) return Object.fromEntries(init.headers.entries());
  if (Array.isArray(init.headers)) return Object.fromEntries(init.headers);
  return init.headers as Record<string, string>;
}

/**
 * Espacement minimal entre deux requêtes (ex. GlobalWineScore : 10 / minute).
 * Une instance par synchronisation.
 */
export class RateLimiter {
  private nextAt = 0;

  constructor(private readonly minIntervalMs: number) {}

  async wait(sleep: (ms: number) => Promise<void>, deadline?: number): Promise<void> {
    const now = Date.now();
    const delay = Math.max(0, this.nextAt - now);
    if (deadline && now + delay > deadline - 1000) throw new BudgetExceededError();
    if (delay > 0) await sleep(delay);
    this.nextAt = Math.max(now, this.nextAt) + this.minIntervalMs;
  }
}

export const defaultSleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** Message d'erreur sûr à stocker en base (`sync_runs.error`), borné. */
export function safeErrorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  return redactUrls(message).replace(/(Bearer|Token|Basic)\s+[A-Za-z0-9._~+/=-]+/g, '$1 ***').slice(0, 500);
}
