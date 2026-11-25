/**
 * Routes « données de marché » du backend embarqué (Vercel) : mêmes services
 * et mêmes DTO que le contrôleur NestJS `backend/src/market-data/market.controller.ts`.
 * Appelé par `app/api/embedded/[...path]/route.ts` avant les routes qui
 * exigent une session (lecture publique, administration réservée au rôle admin).
 * Sans Supabase, les données vivent en mémoire de l'instance (`storage: 'memoire'`).
 */
import 'reflect-metadata';
import { NextRequest, NextResponse } from 'next/server';
import type { SessionUser } from '@/lib/auth/session';
import { readJsonBody, validateDto } from '@/lib/server/validation';
import { startMarketAutoSync } from '@/backend/src/market-data/auto-sync';
import { getMarketDataServices } from '@/backend/src/market-data/create-services';
import { BottleLookupDto } from '@/backend/src/market-data/dto/bottle-lookup.dto';
import { ImportRequestDto, TriggerSyncDto } from '@/backend/src/market-data/dto/market-admin.dto';
import { ListAuctionsQueryDto, ListMarketWinesQueryDto, ListSyncRunsQueryDto } from '@/backend/src/market-data/dto/market-query.dto';
import { toWineProfileRequest, WineProfileQueryDto } from '@/backend/src/market-data/dto/wine-profile.dto';
import { publicSourceStatus } from '@/backend/src/market-data/market-query.service';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Mêmes en-têtes de sécurité que le backend NestJS et le routeur embarqué. */
export function secureApiResponse(response: NextResponse): NextResponse {
  response.headers.set('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
  response.headers.set('X-Frame-Options', 'DENY');
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  response.headers.set('Cache-Control', 'private, no-store, max-age=0');
  return response;
}

export function apiJson(body: unknown, status = 200): NextResponse {
  return secureApiResponse(NextResponse.json(body, { status }));
}

interface NestLikeException {
  getStatus?: () => number;
  getResponse?: () => unknown;
}

/** Exception Nest (`BadRequestException`…) → réponse JSON ; le reste → 500 sans détail. */
export function apiError(error: unknown): NextResponse {
  const nestError = error as NestLikeException;
  if (typeof nestError?.getStatus === 'function' && typeof nestError?.getResponse === 'function') {
    const status = nestError.getStatus();
    const body = nestError.getResponse();
    return apiJson(typeof body === 'string' ? { statusCode: status, message: body } : body, status);
  }
  console.error('[market-routes] erreur :', error instanceof Error ? error.message : error);
  return apiJson({ statusCode: 500, message: 'Internal server error' }, 500);
}

function searchParams(request: NextRequest): Record<string, string> {
  return Object.fromEntries(request.nextUrl.searchParams.entries());
}

/**
 * Traite `path` (sans le préfixe `/api/`, ex. `market/overview`) s'il s'agit
 * d'une route de marché ; renvoie `null` sinon pour laisser le routeur continuer.
 */
export async function handleMarketRoute(request: NextRequest, path: string, user: SessionUser | null): Promise<NextResponse | null> {
  const match = path.match(/^market(?:\/(.*))?$/);
  if (!match) return null;
  const route = match[1] ?? '';
  const method = request.method.toUpperCase();

  const requireAdmin = (): NextResponse | null => {
    if (!user) return apiJson({ statusCode: 401, message: 'Token manquant' }, 401);
    if (user.role !== 'admin') return apiJson({ statusCode: 403, message: 'Accès réservé' }, 403);
    return null;
  };

  try {
    const services = getMarketDataServices();
    // Mode mémoire / développement : synchronisation des sources publiques en
    // arrière-plan, programmée une fois par processus au premier appel.
    startMarketAutoSync(services, { origin: 'next' });

    if (method === 'GET') {
      // Public : erreurs de source réduites à un libellé générique (#253).
      if (route === 'overview') {
        const overview = await services.query.overview();
        return apiJson({ ...overview, sources: overview.sources.map(publicSourceStatus) });
      }
      if (route === 'sources') return apiJson((await services.query.sources()).map(publicSourceStatus));
      if (route === 'sources/details') {
        const denied = requireAdmin();
        if (denied) return denied;
        return apiJson(await services.query.sources());
      }
      if (route === 'wines') {
        const query = await validateDto(ListMarketWinesQueryDto, searchParams(request));
        return apiJson(await services.query.listWines(query));
      }
      const wineMatch = route.match(/^wines\/([^/]+)$/);
      if (wineMatch) {
        if (!UUID_PATTERN.test(wineMatch[1])) return apiJson({ statusCode: 400, message: 'Validation failed (uuid is expected)' }, 400);
        return apiJson(await services.query.wineDetail(wineMatch[1]));
      }
      if (route === 'auctions') {
        const query = await validateDto(ListAuctionsQueryDto, searchParams(request));
        return apiJson(await services.query.auctions(query));
      }
      if (route === 'wine-profile') {
        // Fiche grapeminds : consomme du quota, réservée aux membres connectés.
        if (!user) return apiJson({ statusCode: 401, message: 'Token manquant' }, 401);
        const query = await validateDto(WineProfileQueryDto, searchParams(request));
        return apiJson(await services.profile.profile(toWineProfileRequest(query)));
      }
      const barcodeMatch = route.match(/^barcode\/([^/]+)$/);
      if (barcodeMatch) return apiJson(await services.barcode.lookupBarcode(barcodeMatch[1]));
      if (route === 'sync-runs') {
        const denied = requireAdmin();
        if (denied) return denied;
        const query = await validateDto(ListSyncRunsQueryDto, searchParams(request));
        return apiJson(await services.query.syncRuns(query));
      }
    }

    if (method === 'POST' && route === 'lookup') {
      if (!user) return apiJson({ statusCode: 401, message: 'Token manquant' }, 401);
      const body = await validateDto(BottleLookupDto, await readJsonBody(request));
      return apiJson(await services.lookup.lookup(body));
    }
    if (method === 'POST' && route === 'sync') {
      const denied = requireAdmin();
      if (denied) return denied;
      const body = await validateDto(TriggerSyncDto, await readJsonBody(request));
      return apiJson(body.sourceId ? await services.sync.run(body.sourceId, 'admin') : await services.sync.runDue({ triggeredBy: 'admin' }));
    }
    if (method === 'POST' && route === 'import') {
      const denied = requireAdmin();
      if (denied) return denied;
      const body = await validateDto(ImportRequestDto, await readJsonBody(request));
      return apiJson(await services.sync.importFile(body), 201);
    }

    return apiJson({ statusCode: 404, message: `Cannot ${method} /api/${path}` }, 404);
  } catch (error) {
    return apiError(error);
  }
}
