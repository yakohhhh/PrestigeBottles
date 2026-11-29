/**
 * Client de l'API PrestigeBottles pour l'application mobile : mêmes routes et
 * mêmes données que le site (`lib/api.ts`), authentifiées par un jeton Bearer
 * (le backend accepte l'en-tête Authorization, voir `jwt-auth.guard.ts`).
 */
import type { ListMarketWinesParams } from '../../../backend/src/market-data/contract';
import { ApiError, NetworkError, errorMessage, scanErrorMessage } from './errors';
import type {
  AuthResult,
  Bottle,
  BottleInput,
  BottleInsight,
  CellarAlerts,
  CellarRecommendations,
  CellarStats,
  ListBottlesParams,
  MarketOverview,
  MarketWine,
  MarketWineDetail,
  Paginated,
  PaginatedBottles,
  PortfolioAnalytics,
  RegisterInput,
  ScanImage,
  ScanResult,
  ScanValuation,
  SessionUser,
  ValuationReport,
  ValuationVersion,
} from './types';

/** Fournisseur du jeton de session, branché sur le magasin de session. */
export interface AuthHooks {
  getAccessToken(): string | null;
  /** Rafraîchit la session après un 401 ; renvoie le nouveau jeton, ou null. */
  refresh(): Promise<string | null>;
  /** Session perdue (401 sans rafraîchissement possible). */
  onUnauthorized(): void;
}

export interface ApiClientOptions {
  baseUrl: string;
  fetchImpl?: typeof fetch;
  auth?: AuthHooks;
  /** Délai par défaut d'une requête (ms). */
  timeoutMs?: number;
  /** Délai d'un scan : OCR + recherche des ventes comparables (ms). */
  scanTimeoutMs?: number;
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  json?: unknown;
  body?: FormData;
  /** Envoie le jeton de session (défaut : oui). */
  authenticated?: boolean;
  timeoutMs?: number;
  /** Message si le serveur n'en donne aucun. */
  fallback?: string;
  /** Message d'erreur dédié (scan). */
  errorFor?: (status: number, body: unknown) => string;
}

export const DEFAULT_TIMEOUT_MS = 20_000;
/** Limite de débit du serveur (ex. 5 connexions par minute) : son message est en anglais. */
export const TOO_MANY_REQUESTS = 'Trop de tentatives en peu de temps : patientez une minute, puis réessayez.';
export const SCAN_TIMEOUT_MS = 90_000;
const BOTTLES_PAGE_SIZE = 100;

/** Chaîne de requête sans les valeurs vides (comme `queryString` du site). */
export function queryString(params: object): string {
  const query = Object.entries(params)
    .filter(([, value]) => value !== undefined && value !== null && value !== '')
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`)
    .join('&');
  return query ? `?${query}` : '';
}

async function readBody(res: Response): Promise<unknown> {
  const text = await res.text().catch(() => '');
  if (!text) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

export function createApiClient(options: ApiClientOptions) {
  const baseUrl = options.baseUrl.replace(/\/+$/, '');
  const fetchImpl = options.fetchImpl ?? ((...args: Parameters<typeof fetch>) => fetch(...args));
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const scanTimeoutMs = options.scanTimeoutMs ?? SCAN_TIMEOUT_MS;

  async function send(path: string, opts: RequestOptions, token: string | null): Promise<Response> {
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (opts.json !== undefined) headers['Content-Type'] = 'application/json';
    if (token) headers.Authorization = `Bearer ${token}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? timeoutMs);
    try {
      return await fetchImpl(`${baseUrl}${path}`, {
        method: opts.method ?? 'GET',
        headers,
        body: opts.json !== undefined ? JSON.stringify(opts.json) : opts.body,
        signal: controller.signal,
      });
    } catch (error) {
      if (controller.signal.aborted) {
        throw new ApiError(0, 'Le serveur met trop de temps à répondre : réessayez dans un instant.');
      }
      throw new NetworkError(baseUrl, error);
    } finally {
      clearTimeout(timer);
    }
  }

  async function request<T>(path: string, opts: RequestOptions = {}): Promise<T> {
    const authenticated = opts.authenticated !== false;
    const token = authenticated ? options.auth?.getAccessToken() ?? null : null;
    let res = await send(path, opts, token);

    // Jeton expiré : un seul rafraîchissement, puis la requête est rejouée.
    if (res.status === 401 && authenticated && token && options.auth) {
      const fresh = await options.auth.refresh().catch(() => null);
      if (fresh) {
        res = await send(path, opts, fresh);
      }
      if (res.status === 401) options.auth.onUnauthorized();
    }

    if (!res.ok) {
      const body = await readBody(res);
      const message = opts.errorFor
        ? opts.errorFor(res.status, body)
        : res.status === 429
        ? TOO_MANY_REQUESTS
        : errorMessage(body, opts.fallback ?? `Requête refusée (erreur ${res.status}).`);
      throw new ApiError(res.status, message, body);
    }
    if (res.status === 204) return undefined as T;
    return (await readBody(res)) as T;
  }

  const id = (value: string) => encodeURIComponent(value);

  return {
    baseUrl,
    request,

    // ── Session ────────────────────────────────────────────────────────────
    login(email: string, password: string): Promise<AuthResult> {
      return request('/auth/login', {
        method: 'POST',
        json: { email: email.trim(), password },
        authenticated: false,
        fallback: 'Connexion impossible.',
      });
    },
    register(input: RegisterInput): Promise<AuthResult> {
      return request('/auth/register', {
        method: 'POST',
        json: { ...input, email: input.email.trim(), name: input.name.trim() },
        authenticated: false,
        fallback: 'Inscription impossible.',
      });
    },
    refresh(refreshToken: string): Promise<AuthResult> {
      return request('/auth/refresh', {
        method: 'POST',
        json: { refreshToken },
        authenticated: false,
        fallback: 'Session expirée : reconnectez-vous.',
      });
    },
    async me(): Promise<SessionUser> {
      const body = await request<{ user: SessionUser }>('/auth/me');
      return body.user;
    },
    updateProfile(name: string): Promise<AuthResult> {
      return request('/auth/profile', { method: 'PATCH', json: { name: name.trim() } });
    },
    changePassword(currentPassword: string, newPassword: string): Promise<{ ok: true }> {
      return request('/auth/change-password', { method: 'POST', json: { currentPassword, newPassword } });
    },

    // ── Cave ───────────────────────────────────────────────────────────────
    listBottlesPage(params: ListBottlesParams = {}): Promise<PaginatedBottles> {
      return request(`/bottles${queryString(params)}`, { fallback: 'Impossible de charger la cave.' });
    },
    /** Toute la cave (pages agrégées), comme les vues du site. */
    async listBottles(): Promise<Bottle[]> {
      const first = await request<PaginatedBottles>(`/bottles${queryString({ page: 1, pageSize: BOTTLES_PAGE_SIZE })}`, {
        fallback: 'Impossible de charger la cave.',
      });
      const items = [...first.items];
      for (let page = 2; page <= first.totalPages; page++) {
        const next = await request<PaginatedBottles>(`/bottles${queryString({ page, pageSize: BOTTLES_PAGE_SIZE })}`);
        items.push(...next.items);
      }
      return items;
    },
    getBottle(bottleId: string): Promise<Bottle> {
      return request(`/bottles/${id(bottleId)}`, { fallback: 'Bouteille introuvable.' });
    },
    createBottle(input: BottleInput): Promise<Bottle> {
      return request('/bottles', { method: 'POST', json: input, fallback: "Impossible d'ajouter la bouteille." });
    },
    updateBottle(bottleId: string, input: Partial<BottleInput>): Promise<Bottle> {
      return request(`/bottles/${id(bottleId)}`, {
        method: 'PUT',
        json: input,
        fallback: 'Impossible de modifier la bouteille.',
      });
    },
    deleteBottle(bottleId: string): Promise<void> {
      return request(`/bottles/${id(bottleId)}`, { method: 'DELETE', fallback: 'Impossible de retirer la bouteille.' });
    },
    cellarStats(): Promise<CellarStats> {
      return request('/bottles/stats');
    },

    // ── Scan ───────────────────────────────────────────────────────────────
    /** Lecture de l'étiquette + cote ; rien n'est enregistré avant validation. */
    async scanLabel(image: ScanImage): Promise<ScanResult> {
      const form = new FormData();
      // React Native envoie le fichier local désigné par son URI.
      form.append('image', { uri: image.uri, name: image.name, type: image.mimeType } as unknown as Blob);
      const body = await request<{ scanResult?: ScanResult } & Partial<ScanResult>>('/ocr/scan', {
        method: 'POST',
        body: form,
        timeoutMs: scanTimeoutMs,
        errorFor: scanErrorMessage,
      });
      const result = body?.scanResult ?? (body?.scanData && body.valuation ? (body as ScanResult) : undefined);
      if (!result?.scanData || !result.valuation) {
        throw new ApiError(502, 'Réponse du scan invalide : aucune étiquette exploitable.');
      }
      return result;
    },
    /** Cote d'une cuvée choisie après le scan, par l'identifiant du vin (#209). */
    scanQuote(wineId: string, millesime: string, format?: string | null): Promise<ScanValuation> {
      return request(`/ocr/cote${queryString({ wineId, millesime, format: format ?? undefined })}`, {
        fallback: 'Cote indisponible.',
      });
    },

    // ── Analyses ───────────────────────────────────────────────────────────
    bottleInsight(bottleId: string): Promise<BottleInsight> {
      return request(`/insights/bottles/${id(bottleId)}`, { fallback: 'Analyse indisponible.' });
    },
    valuationHistory(bottleId: string): Promise<ValuationVersion[]> {
      return request(`/insights/bottles/${id(bottleId)}/valuations`);
    },
    recommendations(): Promise<CellarRecommendations> {
      return request('/insights/recommendations', { fallback: 'Recommandations indisponibles.' });
    },
    portfolioAnalytics(): Promise<PortfolioAnalytics> {
      return request('/analytics/portfolio', { fallback: 'Analyse de marché indisponible.' });
    },
    alerts(): Promise<CellarAlerts> {
      return request('/alerts', { fallback: 'Alertes indisponibles.' });
    },

    // ── Rapports ───────────────────────────────────────────────────────────
    reports(): Promise<ValuationReport[]> {
      return request('/reports', { fallback: 'Rapports indisponibles.' });
    },
    report(reportId: string): Promise<ValuationReport> {
      return request(`/reports/${id(reportId)}`);
    },
    createReport(): Promise<ValuationReport> {
      return request('/reports', { method: 'POST', fallback: 'Impossible de générer le rapport.' });
    },

    // ── Marché (public) ────────────────────────────────────────────────────
    marketOverview(): Promise<MarketOverview> {
      return request('/market/overview', { fallback: 'Marché indisponible.' });
    },
    marketWines(params: ListMarketWinesParams = {}): Promise<Paginated<MarketWine>> {
      return request(`/market/wines${queryString(params)}`, { fallback: 'Marché indisponible.' });
    },
    marketWine(wineVintageId: string): Promise<MarketWineDetail> {
      return request(`/market/wines/${id(wineVintageId)}`, { fallback: 'Vin introuvable.' });
    },
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;
