import { envInt, envUrl, envValue } from '../env';
import { defaultSleep } from '../http';
import type { FetchLike } from '../types';

/**
 * Client de l'API publique grapeminds (https://grapeminds.eu/developers/wine-api) :
 * fiche descriptive d'un vin (cépages, description, accords, profil gustatif)
 * et fenêtre de dégustation, consultées À LA DEMANDE pour la bouteille qu'un
 * membre connecté regarde.
 *
 * Conditions d'utilisation (https://grapeminds.eu/terms-publicapi) : usage
 * interne à l'intégration, stockage / archivage permanent et réutilisation hors
 * de cet usage interdits sans accord écrit, pas d'aspiration en masse, pas
 * d'enrichissement de bases externes. D'où : aucune écriture en base, aucune
 * synchronisation, seulement un cache EN MÉMOIRE de courte durée (24 h par
 * défaut, 500 entrées) pour économiser le quota.
 *
 * Quota (plan gratuit) : 250 appels / MOIS partagés par toutes les clés, 60 / min,
 * 5 / s. Chaque appel compte (`/ping` compris). Le client lit `X-Monthly-*` et
 * refuse d'appeler sous `GRAPEMINDS_MIN_REMAINING` restants (statut `quota-epuise`).
 *
 * La clé (`GRAPEMINDS_API_KEY`) ne part que dans l'en-tête `Authorization` :
 * jamais dans une URL, un message d'erreur ou un journal.
 */

export const GRAPEMINDS_DEFAULT_URL = 'https://api.grapeminds.eu/public/v1';
export const GRAPEMINDS_KEY_ENV = 'GRAPEMINDS_API_KEY';
const DEFAULT_TTL_MS = 24 * 60 * 60 * 1000;
const DEFAULT_MAX_ENTRIES = 500;
const DEFAULT_MIN_REMAINING = 5;
const DEFAULT_TIMEOUT_MS = 8_000;
/** Langue par défaut des fiches (site en français). */
export const GRAPEMINDS_DEFAULT_LANG = 'fr';
/**
 * Fiche reçue sans texte dans la langue demandée (grapeminds génère les
 * traductions à la demande) : gardée moins longtemps pour récupérer la traduction.
 */
const SHORT_TTL_MS = 15 * 60 * 1000;
/** Au-delà, un 429 n'est pas réessayé (chaque essai consomme du quota). */
const MAX_RETRY_AFTER_MS = 2_000;

export type GrapemindsStatus = 'ok' | 'non-configure' | 'introuvable' | 'quota-epuise' | 'non-autorise' | 'indisponible';

/** Texte localisé : objet `{ text, text_long, language }` ou tableau de ces objets. */
export type GrapemindsText = string | { text?: string | null; text_long?: string | null; language?: string | null } | null;

export interface GrapemindsSearchItem {
  id: number;
  lwin: string | null;
  display_name: string;
  color: string | null;
  residual_sugar?: number | null;
  producer_name: string | null;
  producer_title: string | null;
  producer_display_name: string | null;
}

export interface GrapemindsSearchResponse {
  data: GrapemindsSearchItem[];
  meta?: { query?: string; count?: number };
}

export interface GrapemindsFlavorProfile {
  sweetness: number | null;
  acidity: number | null;
  tannins: number | null;
  alcohol: number | null;
  body: number | null;
  finish: number | null;
}

export interface GrapemindsWine {
  id: number;
  lwin: string | null;
  display_name: string;
  color: string | null;
  type: string | null;
  sub_type: string | null;
  residual_sugar?: number | null;
  producer?: { id: number; name: string | null; title: string | null; display_name: string | null } | null;
  region?: { id: number; name: string | null; country: string | null; language?: string | null } | null;
  grapes?: { id: number; name: string }[] | null;
  description?: GrapemindsText | GrapemindsText[];
  tasting_notes?: GrapemindsText | GrapemindsText[];
  pairing?: GrapemindsText | GrapemindsText[];
  flavor_profile?: Partial<GrapemindsFlavorProfile> | null;
}

/** `from` / `to` : années APRÈS le millésime (pas des années civiles). */
export interface GrapemindsDrinkingPeriod {
  id: number;
  wine_id: number;
  lang: string;
  from: number | null;
  to: number | null;
  statement: string | null;
  young?: string | null;
  ripe?: string | null;
  storage?: string | null;
}

export interface GrapemindsQuota {
  monthlyLimit: number | null;
  monthlyRemaining: number | null;
}

export interface GrapemindsResult<T> {
  status: GrapemindsStatus;
  data: T | null;
  /** 404 « contenu en cours de génération » (fenêtre de dégustation) : réessayer dans ~30 s. */
  generating?: boolean;
  /** Message lisible, sans secret. */
  message?: string;
  /** Vrai si la réponse vient du cache mémoire (aucun appel). */
  cached?: boolean;
}

export interface GrapemindsClientOptions {
  fetch?: FetchLike;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
}

interface CacheEntry {
  expires: number;
  value: GrapemindsResult<unknown>;
}

/** Langue d'un texte grapeminds (langue demandée préférée dans un tableau), null si inconnue. */
export function grapemindsTextLanguage(
  value: GrapemindsText | GrapemindsText[] | undefined,
  preferred: string = GRAPEMINDS_DEFAULT_LANG,
): string | null {
  const items = Array.isArray(value) ? value : [value];
  const languages = items
    .map((item) => (item && typeof item === 'object' && typeof item.language === 'string' ? item.language.toLowerCase() : null))
    .filter((language): language is string => language !== null);
  return languages.includes(preferred) ? preferred : (languages[0] ?? null);
}

/** Code de langue sûr pour une URL et un en-tête (2 lettres minuscules), sinon la langue par défaut. */
function safeLang(lang: string | undefined): string {
  const code = (lang ?? '').trim().toLowerCase();
  return /^[a-z]{2}$/.test(code) ? code : GRAPEMINDS_DEFAULT_LANG;
}

function headerInt(response: Response, name: string): number | null {
  const raw = response.headers.get(name);
  if (raw === null || raw.trim() === '') return null;
  const value = Number(raw);
  return Number.isFinite(value) ? value : null;
}

function retryAfterMs(response: Response): number | null {
  const seconds = headerInt(response, 'retry-after');
  return seconds === null ? null : Math.max(0, seconds * 1000);
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

function monthOf(epochMs: number): string {
  return new Date(epochMs).toISOString().slice(0, 7);
}

export class GrapemindsClient {
  private readonly cache = new Map<string, CacheEntry>();
  private readonly inFlight = new Map<string, Promise<GrapemindsResult<unknown>>>();
  private quotaState: (GrapemindsQuota & { month: string }) | null = null;
  /** Nombre d'appels réseau réellement émis par ce processus (suivi du quota, tests). */
  callsMade = 0;

  constructor(private readonly options: GrapemindsClientOptions = {}) {}

  /** Clé présente dans l'environnement (lue à chaque appel, jamais exposée). */
  configured(): boolean {
    return envValue(GRAPEMINDS_KEY_ENV) !== undefined;
  }

  /** Dernier état connu du quota mensuel (en-têtes `X-Monthly-*`), oublié au changement de mois. */
  quota(): GrapemindsQuota | null {
    if (!this.quotaState || this.quotaState.month !== monthOf(this.now())) return null;
    return { monthlyLimit: this.quotaState.monthlyLimit, monthlyRemaining: this.quotaState.monthlyRemaining };
  }

  /** `lang` : langue de l'utilisateur, transmise en `Accept-Language` (et dans la clé de cache). */
  search(query: string, limit = 10, lang: string = GRAPEMINDS_DEFAULT_LANG): Promise<GrapemindsResult<GrapemindsSearchItem[]>> {
    const q = query.trim().slice(0, 255);
    if (q.length < 3) return Promise.resolve({ status: 'introuvable', data: null, message: 'Recherche trop courte (3 caractères minimum)' });
    const params = new URLSearchParams({ q, limit: String(Math.min(100, Math.max(1, Math.round(limit)))) });
    return this.get<GrapemindsSearchResponse>(`/wines/search?${params.toString()}`, safeLang(lang)).then((result) => ({
      ...result,
      data: result.data ? (Array.isArray(result.data.data) ? result.data.data : []) : null,
    }));
  }

  wine(id: number, lang: string = GRAPEMINDS_DEFAULT_LANG): Promise<GrapemindsResult<GrapemindsWine>> {
    const language = safeLang(lang);
    const untranslated = (body: { data: GrapemindsWine }) => {
      const found = grapemindsTextLanguage(body?.data?.description, language);
      return found !== null && found !== language;
    };
    return this.get<{ data: GrapemindsWine }>(`/wines/${Math.trunc(id)}`, language, untranslated).then((result) => ({
      ...result,
      data: result.data?.data ?? null,
      status: result.status === 'ok' && !result.data?.data ? 'introuvable' : result.status,
    }));
  }

  drinkingPeriod(wineId: number, lang: string = GRAPEMINDS_DEFAULT_LANG): Promise<GrapemindsResult<GrapemindsDrinkingPeriod>> {
    const language = safeLang(lang);
    return this.get<GrapemindsDrinkingPeriod>(`/drinking-periods/${Math.trunc(wineId)}?lang=${language}`, language);
  }

  private now(): number {
    return this.options.now ? this.options.now() : Date.now();
  }

  private async get<T>(path: string, lang: string, shortCache?: (data: T) => boolean): Promise<GrapemindsResult<T>> {
    const key = envValue(GRAPEMINDS_KEY_ENV);
    if (!key) return { status: 'non-configure', data: null, message: `${GRAPEMINDS_KEY_ENV} non défini` };

    const cacheKey = `${path}|${lang}`;
    const now = this.now();
    const hit = this.cache.get(cacheKey);
    if (hit && hit.expires > now) {
      // Réinsertion : l'entrée devient la plus récente (éviction LRU).
      this.cache.delete(cacheKey);
      this.cache.set(cacheKey, hit);
      return { ...(hit.value as GrapemindsResult<T>), cached: true };
    }
    if (hit) this.cache.delete(cacheKey);

    const pending = this.inFlight.get(cacheKey);
    if (pending) return pending as Promise<GrapemindsResult<T>>;

    const remaining = this.quota()?.monthlyRemaining;
    if (typeof remaining === 'number' && remaining <= envInt('GRAPEMINDS_MIN_REMAINING', DEFAULT_MIN_REMAINING, 0, 250)) {
      return { status: 'quota-epuise', data: null, message: `Quota mensuel grapeminds presque épuisé (${remaining} appel(s) restant(s))` };
    }

    const request = this.call<T>(path, key, lang)
      .then((result) => {
        // Seules les réponses stables sont gardées : pas les erreurs passagères ni « en génération ».
        if (result.status === 'ok' || (result.status === 'introuvable' && !result.generating)) {
          this.remember(cacheKey, result, Boolean(result.data && shortCache?.(result.data)));
        }
        return result;
      })
      .finally(() => this.inFlight.delete(cacheKey));
    this.inFlight.set(cacheKey, request as Promise<GrapemindsResult<unknown>>);
    return request;
  }

  private remember(cacheKey: string, value: GrapemindsResult<unknown>, short = false): void {
    const configured = envInt('GRAPEMINDS_CACHE_TTL_MS', DEFAULT_TTL_MS, 0, 7 * DEFAULT_TTL_MS);
    const ttl = short ? Math.min(configured, SHORT_TTL_MS) : configured;
    if (ttl <= 0) return;
    const max = envInt('GRAPEMINDS_CACHE_MAX_ENTRIES', DEFAULT_MAX_ENTRIES, 1, 10_000);
    while (this.cache.size >= max) {
      const oldest = this.cache.keys().next().value;
      if (oldest === undefined) break;
      this.cache.delete(oldest);
    }
    this.cache.set(cacheKey, { expires: this.now() + ttl, value });
  }

  private updateQuota(response: Response): void {
    const monthlyLimit = headerInt(response, 'x-monthly-limit');
    const monthlyRemaining = headerInt(response, 'x-monthly-remaining');
    if (monthlyLimit === null && monthlyRemaining === null) return;
    this.quotaState = {
      month: monthOf(this.now()),
      monthlyLimit: monthlyLimit ?? this.quotaState?.monthlyLimit ?? null,
      monthlyRemaining: monthlyRemaining ?? this.quotaState?.monthlyRemaining ?? null,
    };
  }

  /** Un appel, au plus une nouvelle tentative sur 429 si `Retry-After` ≤ 2 s. */
  private async call<T>(path: string, key: string, lang: string): Promise<GrapemindsResult<T>> {
    const url = `${envUrl('GRAPEMINDS_API_URL', GRAPEMINDS_DEFAULT_URL)}${path}`;
    const fetchImpl = this.options.fetch ?? ((input: string, init?: RequestInit) => fetch(input, init));
    const sleep = this.options.sleep ?? defaultSleep;
    const timeoutMs = envInt('GRAPEMINDS_TIMEOUT_MS', DEFAULT_TIMEOUT_MS, 1_000, 30_000);

    for (let attempt = 0; attempt < 2; attempt += 1) {
      let response: Response;
      try {
        this.callsMade += 1;
        response = await fetchImpl(url, {
          method: 'GET',
          headers: { Authorization: `Bearer ${key}`, Accept: 'application/json', 'Accept-Language': lang },
          cache: 'no-store',
          signal: AbortSignal.timeout(timeoutMs),
        });
      } catch (error) {
        const reason = error instanceof Error && error.name === 'TimeoutError' ? 'délai dépassé' : 'erreur réseau';
        return { status: 'indisponible', data: null, message: `grapeminds injoignable (${reason})` };
      }
      this.updateQuota(response);

      if (response.ok) {
        const body = await readJson(response);
        if (body === null || typeof body !== 'object') {
          return { status: 'indisponible', data: null, message: 'Réponse JSON invalide' };
        }
        return { status: 'ok', data: body as T };
      }

      if (response.status === 401 || response.status === 403) {
        return { status: 'non-autorise', data: null, message: `Clé grapeminds refusée (HTTP ${response.status})` };
      }
      if (response.status === 404) {
        const body = (await readJson(response)) as { generating?: unknown } | null;
        const generating = body?.generating === true;
        return {
          status: 'introuvable',
          data: null,
          generating,
          message: generating ? 'Contenu en cours de génération par grapeminds, réessayez dans 30 s' : 'Introuvable chez grapeminds',
        };
      }
      if (response.status === 429) {
        const wait = retryAfterMs(response);
        if (this.quota()?.monthlyRemaining === 0) {
          return { status: 'quota-epuise', data: null, message: 'Quota mensuel grapeminds épuisé' };
        }
        if (attempt === 0 && wait !== null && wait <= MAX_RETRY_AFTER_MS) {
          await sleep(wait);
          continue;
        }
        const seconds = wait === null ? null : Math.ceil(wait / 1000);
        return {
          status: 'indisponible',
          data: null,
          message: `Limite de débit grapeminds atteinte${seconds !== null ? `, réessayez dans ${seconds} s` : ''}`,
        };
      }
      return { status: 'indisponible', data: null, message: `HTTP ${response.status}` };
    }
    return { status: 'indisponible', data: null, message: 'Limite de débit grapeminds atteinte' };
  }
}
