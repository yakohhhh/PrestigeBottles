import 'reflect-metadata';
import sharp from 'sharp';
import { EMBEDDED_CONFIG_ERROR, isEmbeddedBackend } from '@/lib/server/embedded-mode';
import { readBoundedBody, readJsonBody, validateDto } from '@/lib/server/validation';
import { limitEmbeddedRequest } from '@/lib/server/embedded-rate-limit';
import { limitShared } from '@/backend/src/common/shared-rate-limit';
import { rateLimitKey } from '@/backend/src/common/client-key';
import { RegisterDto } from '@/backend/src/auth/dto/register.dto';
import { LoginDto } from '@/backend/src/auth/dto/login.dto';
import { ChangePasswordDto } from '@/backend/src/auth/dto/change-password.dto';
import { DeleteAccountDto } from '@/backend/src/account/dto/delete-account.dto';
import { UpdateProfileDto } from '@/backend/src/auth/dto/update-profile.dto';
import { CreateBottleDto } from '@/backend/src/bottles/dto/create-bottle.dto';
import { UpdateBottleDto } from '@/backend/src/bottles/dto/update-bottle.dto';
import { ListBottlesQueryDto } from '@/backend/src/bottles/dto/list-bottles-query.dto';
import { RegionHintQueryDto } from '@/backend/src/bottles/dto/region-hint-query.dto';
import { deduceRegion } from '@/backend/src/market/authenticity';
import { ScanQuoteQueryDto } from '@/backend/src/ocr/dto/scan-quote-query.dto';
import { AssignCustodyDto } from '@/backend/src/storage/dto/assign-custody.dto';
import { ReviewReportDto } from '@/backend/src/reports/dto/review-report.dto';
import { NlQueryDto } from '@/backend/src/ai/dto/nl-query.dto';
import { CreateProductDto } from '@/backend/src/products/dto/create-product.dto';
import { UpdateProductDto } from '@/backend/src/products/dto/update-product.dto';
import { ListProductsQueryDto } from '@/backend/src/products/dto/list-products-query.dto';
import { CartItemsDto } from '@/backend/src/cart/dto/cart-items.dto';
import { CreateListingDto } from '@/backend/src/listings/dto/create-listing.dto';
import { UpdateListingDto } from '@/backend/src/listings/dto/update-listing.dto';
import { ListListingsQueryDto } from '@/backend/src/listings/dto/list-listings-query.dto';
import { MarkSoldDto } from '@/backend/src/listings/dto/mark-sold.dto';
import { CellarInsightsQueryDto } from '@/backend/src/insights/dto/cellar-insights-query.dto';
import { MarketMatchDecisionDto } from '@/backend/src/insights/dto/market-match-decision.dto';
import { MAX_HISTORY_BOTTLES } from '@/backend/src/insights/insights.service';
import { NextRequest, NextResponse } from 'next/server';
import { SESSION_COOKIE, SESSION_MAX_AGE_SECONDS, SessionUser, verifySessionToken } from '@/lib/auth/session';
import { getTrustedClientIp } from '@/lib/auth/client-ip';
import { requestAccessToken } from '@/lib/supabase/server';
import { handleMarketRoute } from '@/lib/server/market-routes';
import { isFrozenApiPath } from '@/lib/features';
import { usesSupabaseAuth, updateSupabaseProfile, changeSupabasePassword } from '@/backend/src/auth/supabase-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
// L'OCR (Tesseract) peut être long au démarrage à froid.
export const maxDuration = 60;

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const ALLOWED_IMAGE_MIME = /^image\/(jpe?g|png|webp|heic|heif)$/i;
/** Même contrôle que `ParseUUIDPipe` côté Nest. */
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Mêmes en-têtes de sécurité que le backend NestJS (backend/src/main.ts). */
function secure(response: NextResponse): NextResponse {
  response.headers.set(
    'Content-Security-Policy',
    "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
  );
  response.headers.set('X-Frame-Options', 'DENY');
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  response.headers.set('Cache-Control', 'private, no-store, max-age=0');
  return response;
}

function json(body: unknown, status = 200, extraHeaders?: Record<string, string>): NextResponse {
  const response = NextResponse.json(body, { status });
  for (const [key, value] of Object.entries(extraHeaders ?? {})) {
    response.headers.set(key, value);
  }
  return secure(response);
}

async function getSessionUser(request: NextRequest): Promise<SessionUser | null> {
  const token = await requestAccessToken(request);
  return verifySessionToken(token);
}

async function readImageUpload(request: NextRequest): Promise<{ buffer: Buffer } | NextResponse> {
  const bytes = await readBoundedBody(request, MAX_UPLOAD_BYTES + 65536);
  const form = await new Response(Buffer.from(bytes), { headers: request.headers }).formData().catch(() => null);
  const file = form?.get('image');
  if (!form || !(file instanceof File)) {
    return json({ statusCode: 400, message: 'Un fichier image est requis (champ: image)' }, 400);
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return json({ statusCode: 400, message: 'Image trop volumineuse (10 Mo max)' }, 400);
  }
  if (!ALLOWED_IMAGE_MIME.test(file.type)) {
    return json({ statusCode: 400, message: `Type de fichier non supporté: ${file.type}` }, 400);
  }
  const buffer = Buffer.from(await file.arrayBuffer());
  const metadata = await sharp(buffer, { limitInputPixels: 40_000_000 }).metadata().catch(() => null);
  if (!metadata?.format || !['jpeg', 'png', 'webp', 'heif'].includes(metadata.format)) {
    return json({ statusCode: 400, message: 'Image invalide ou format non supporté' }, 400);
  }
  return { buffer };
}

interface NestLikeException {
  getStatus?: () => number;
  getResponse?: () => unknown;
}

function errorToResponse(error: unknown): NextResponse {
  const nestError = error as NestLikeException;
  if (typeof nestError?.getStatus === 'function' && typeof nestError?.getResponse === 'function') {
    const status = nestError.getStatus();
    const body = nestError.getResponse();
    const payload =
      typeof body === 'string' ? { statusCode: status, message: body } : (body as Record<string, unknown>);
    const retryAfter = (payload as { retryAfter?: unknown }).retryAfter;
    return json(
      payload,
      status,
      typeof retryAfter === 'number' ? { 'Retry-After': String(retryAfter) } : undefined,
    );
  }
  console.error('[embedded-backend] unhandled error:', error);
  return json({ statusCode: 500, message: 'Internal server error' }, 500);
}

async function dispatch(request: NextRequest, segments: string[]): Promise<NextResponse> {
  const method = request.method.toUpperCase();
  const path = segments.join('/');
  // Module gelé (#210) : même réponse qu'une route inexistante, sans charger le backend.
  if (isFrozenApiPath(path)) return json({ statusCode: 404, message: `Cannot ${method} /api/${path}` }, 404);

  // Import dynamique : si la configuration est invalide (ex. AUTH_SECRET
  // manquant en production), on renvoie une indisponibilité explicite plutôt que de
  // casser tout le déploiement.
  let backend: ReturnType<typeof import('@/lib/server/embedded-backend')['getEmbeddedBackend']>;
  try {
    const { getEmbeddedBackend } = await import('@/lib/server/embedded-backend');
    backend = getEmbeddedBackend();
  } catch (error) {
    console.error('[embedded-backend] init failed:', error);
    return json({ ...EMBEDDED_CONFIG_ERROR }, 503);
  }

  const user = await getSessionUser(request);

  const requireUser = (): SessionUser | NextResponse =>
    user ?? json({ statusCode: 401, message: 'Token manquant' }, 401);
  const requireAdmin = (): SessionUser | NextResponse => {
    if (!user) return json({ statusCode: 401, message: 'Token manquant' }, 401);
    if (user.role !== 'admin') return json({ statusCode: 403, message: 'Accès réservé' }, 403);
    return user;
  };

  try {
    limitEmbeddedRequest(getTrustedClientIp(request), path);
    // ── Santé ────────────────────────────────────────────────────────────────
    if (method === 'GET' && path === 'health') {
      return json({ status: 'ok', mode: 'embedded', timestamp: new Date().toISOString() });
    }
    if (method === 'GET' && path === 'health/ollama') {
      return json({ status: 'unavailable', reason: 'Ollama non disponible en serverless' });
    }

    // ── Auth ─────────────────────────────────────────────────────────────────
    if (method === 'POST' && path === 'auth/login') {
      await limitShared('auth/login', rateLimitKey(getTrustedClientIp(request)));
      const body = await validateDto(LoginDto, await readJsonBody(request));
      return json(await backend.auth.login(body.email, body.password, getTrustedClientIp(request)));
    }
    if (method === 'POST' && path === 'auth/register') {
      const body = await validateDto(RegisterDto, await readJsonBody(request));
      return json(await backend.auth.register(body.email, body.password, body.name, body), 201);
    }
    if (method === 'GET' && path === 'auth/me') {
      const u = requireUser();
      if (u instanceof NextResponse) return u;
      return json({ user: u });
    }
    if (method === 'PATCH' && path === 'auth/profile') {
      const u = requireUser();
      if (u instanceof NextResponse) return u;
      const body = await validateDto(UpdateProfileDto, await readJsonBody(request));
      if (usesSupabaseAuth()) return json(await updateSupabaseProfile((await requestAccessToken(request))!, body.name));
      backend.users.updateName(u.id, body.name);
      const result = backend.auth.issueForUser(u.id);
      if (request.headers.get('authorization')) return json(result);
      // Session navigateur : le jeton frais reste dans le cookie HttpOnly, jamais dans la réponse.
      const response = json({ user: result.user });
      response.cookies.set(SESSION_COOKIE, String(result.accessToken), {
        httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: SESSION_MAX_AGE_SECONDS,
      });
      return response;
    }
    if (method === 'POST' && path === 'auth/change-password') {
      const u = requireUser();
      if (u instanceof NextResponse) return u;
      const body = await validateDto(ChangePasswordDto, await readJsonBody(request));
      if (usesSupabaseAuth()) {
        await changeSupabasePassword((await requestAccessToken(request))!, body.currentPassword, body.newPassword);
        return json({ ok: true });
      }
      await backend.users.changePassword(u.id, body.currentPassword, body.newPassword);
      return json({ ok: true });
    }

    // ── Export et suppression du compte (#262) ───────────────────────────────
    if (method === 'GET' && path === 'account/export') {
      const u = requireUser();
      if (u instanceof NextResponse) return u;
      return json(await backend.account.exportData(u, (await requestAccessToken(request))!));
    }
    if (method === 'POST' && path === 'account/delete') {
      const u = requireUser();
      if (u instanceof NextResponse) return u;
      const body = await validateDto(DeleteAccountDto, await readJsonBody(request));
      await backend.account.deleteAccount(u, body.password);
      return json({ ok: true });
    }

    // ── Catalogue produits (#26) : lecture publique, écriture admin ──────────
    if (path === 'categories' && method === 'GET') {
      return json(await backend.products.listCategories());
    }
    if (path === 'products' && method === 'GET') {
      const query = await validateDto(ListProductsQueryDto, Object.fromEntries(request.nextUrl.searchParams.entries()));
      return json(await backend.products.listProducts(query));
    }
    if (path === 'products' && method === 'POST') {
      const admin = requireAdmin();
      if (admin instanceof NextResponse) return admin;
      const body = await validateDto(CreateProductDto, await readJsonBody(request));
      return json(await backend.products.createProduct(body), 201);
    }
    const productMatch = path.match(/^products\/([^/]+)$/);
    if (productMatch && method === 'GET') {
      const product = await backend.products.getProduct(productMatch[1]);
      return product ? json(product) : json({ statusCode: 404, message: `Product ${productMatch[1]} not found` }, 404);
    }
    if (productMatch && (method === 'PUT' || method === 'DELETE')) {
      const admin = requireAdmin();
      if (admin instanceof NextResponse) return admin;
      const id = productMatch[1];
      if (!UUID_PATTERN.test(id)) return json({ statusCode: 400, message: 'Validation failed (uuid is expected)' }, 400);
      if (method === 'PUT') {
        const body = await validateDto(UpdateProductDto, await readJsonBody(request));
        return json(await backend.products.updateProduct(id, body));
      }
      await backend.products.deleteProduct(id);
      return json({ message: `Product ${id} deleted successfully` });
    }
    if (path === 'admin/products' && method === 'GET') {
      const admin = requireAdmin();
      if (admin instanceof NextResponse) return admin;
      const query = await validateDto(ListProductsQueryDto, Object.fromEntries(request.nextUrl.searchParams.entries()));
      return json(await backend.products.listProducts(query, { includeInactive: true }));
    }

    // ── Annonces entre membres : lecture publique, gestion par le vendeur ────
    if (path === 'listings' && method === 'GET') {
      const query = await validateDto(ListListingsQueryDto, Object.fromEntries(request.nextUrl.searchParams.entries()));
      return json(await backend.listings.listPublic(query));
    }
    if (path === 'listings' && method === 'POST') {
      const seller = requireUser();
      if (seller instanceof NextResponse) return seller;
      const body = await validateDto(CreateListingDto, await readJsonBody(request));
      return json(await backend.listings.createListing(body, seller.id), 201);
    }
    if (path === 'listings/mine' && method === 'GET') {
      const seller = requireUser();
      if (seller instanceof NextResponse) return seller;
      const query = await validateDto(ListListingsQueryDto, Object.fromEntries(request.nextUrl.searchParams.entries()));
      return json(await backend.listings.listMine(query, seller.id));
    }
    const listingSoldMatch = path.match(/^listings\/([^/]+)\/mark-sold$/);
    if (listingSoldMatch && method === 'POST') {
      const admin = requireAdmin();
      if (admin instanceof NextResponse) return admin;
      if (!UUID_PATTERN.test(listingSoldMatch[1])) return json({ statusCode: 400, message: 'Validation failed (uuid is expected)' }, 400);
      const body = await validateDto(MarkSoldDto, await readJsonBody(request));
      return json(await backend.listings.markSold(listingSoldMatch[1], body.soldPriceEur));
    }
    const listingMatch = path.match(/^listings\/([^/]+)$/);
    if (listingMatch && ['GET', 'PATCH', 'DELETE'].includes(method)) {
      const id = listingMatch[1];
      if (!UUID_PATTERN.test(id)) return json({ statusCode: 400, message: 'Validation failed (uuid is expected)' }, 400);
      // Lecture publique ; le vendeur (ou un admin) voit aussi ses brouillons.
      if (method === 'GET') return json(await backend.listings.getListing(id, user ?? undefined));
      const seller = requireUser();
      if (seller instanceof NextResponse) return seller;
      if (method === 'PATCH') {
        const body = await validateDto(UpdateListingDto, await readJsonBody(request));
        return json(await backend.listings.updateListing(id, body, seller.id));
      }
      await backend.listings.deleteListing(id, seller.id);
      return json({ message: `Listing ${id} deleted successfully` });
    }

    // ── Données de marché (cotes, enchères, sources) : lecture publique, admin pour sync/import ──
    const marketResponse = await handleMarketRoute(request, path, user);
    if (marketResponse) return marketResponse;

    // ── Tout le reste exige une session ──────────────────────────────────────
    const sessionUser = requireUser();
    if (sessionUser instanceof NextResponse) return sessionUser;
    const ownerId = sessionUser.id;

    // Panier (#29)
    if (path === 'cart' && method === 'GET') {
      return json(await backend.cart.getCart(ownerId));
    }
    if (path === 'cart' && method === 'PUT') {
      const body = await validateDto(CartItemsDto, await readJsonBody(request));
      return json(await backend.cart.replaceCart(ownerId, body.items));
    }
    if (path === 'cart/merge' && method === 'POST') {
      const body = await validateDto(CartItemsDto, await readJsonBody(request));
      return json(await backend.cart.mergeCart(ownerId, body.items));
    }

    // Bouteilles
    if (path === 'bottles' && method === 'GET') {
      const query = await validateDto(ListBottlesQueryDto, Object.fromEntries(request.nextUrl.searchParams.entries()));
      return json(await backend.bottles.listBottles(query, ownerId));
    }
    if (path === 'bottles' && method === 'POST') {
      const body = await validateDto(CreateBottleDto, await readJsonBody(request));
      return json(await backend.bottles.createBottle(body, ownerId), 201);
    }
    if (path === 'bottles/stats' && method === 'GET') {
      return json(await backend.bottles.getCellarStats(ownerId));
    }
    // Région déduite du référentiel pour une saisie à la main (#256).
    if (path === 'bottles/region-hint' && method === 'GET') {
      const query = await validateDto(RegionHintQueryDto, Object.fromEntries(request.nextUrl.searchParams.entries()));
      return json(deduceRegion(query.nom, query.appellation ?? '') ?? { region: null, source: null });
    }
    const bottleMatch = path.match(/^bottles\/([^/]+)$/);
    if (bottleMatch) {
      const id = bottleMatch[1];
      if (method === 'GET') {
        const bottle = await backend.bottles.getBottleById(id, ownerId);
        return bottle ? json(bottle) : json({ statusCode: 404, message: `Bottle with id ${id} not found` }, 404);
      }
      if (method === 'PUT') {
        const body = await validateDto(UpdateBottleDto, await readJsonBody(request));
        const updated = await backend.bottles.updateBottle(id, body, ownerId);
        return updated ? json(updated) : json({ statusCode: 404, message: `Bottle with id ${id} not found` }, 404);
      }
      if (method === 'DELETE') {
        const deleted = await backend.bottles.deleteBottle(id, ownerId);
        return deleted
          ? json({ message: `Bottle ${id} deleted successfully` })
          : json({ statusCode: 404, message: `Bottle with id ${id} not found` }, 404);
      }
    }

    // Insights
    if (path === 'insights/recommendations' && method === 'GET') {
      return json(await backend.insights.getCellarRecommendations(ownerId));
    }
    // Valorisations de la cave par pages et historiques groupés (#257) : même contrat que le contrôleur Nest.
    if (path === 'insights/bottles' && method === 'GET') {
      const query = await validateDto(CellarInsightsQueryDto, Object.fromEntries(request.nextUrl.searchParams.entries()));
      return json(await backend.insights.getCellarInsights(ownerId, query.page, query.pageSize));
    }
    if (path === 'insights/valuations' && method === 'GET') {
      const ids = (request.nextUrl.searchParams.get('ids') ?? '').split(',').map((id) => id.trim()).filter(Boolean);
      if (ids.length > MAX_HISTORY_BOTTLES) {
        return json({ statusCode: 400, message: `Au plus ${MAX_HISTORY_BOTTLES} bouteilles par requête` }, 400);
      }
      if (ids.some((id) => !UUID_PATTERN.test(id))) {
        return json({ statusCode: 400, message: "ids doit être une liste d'identifiants de bouteilles séparés par des virgules" }, 400);
      }
      return json(await backend.insights.getValuationHistories(ids, ownerId));
    }
    // Décision du membre sur un rapprochement à confirmer (#254).
    const matchDecision = path.match(/^insights\/bottles\/([^/]+)\/market-match$/);
    if (matchDecision && method === 'PUT') {
      const body = await validateDto(MarketMatchDecisionDto, await readJsonBody(request));
      return json(await backend.insights.decideMarketMatch(matchDecision[1], ownerId, body.wineVintageId, body.decision));
    }
    const valuationsMatch = path.match(/^insights\/bottles\/([^/]+)\/valuations$/);
    if (valuationsMatch && method === 'GET') {
      return json(await backend.insights.getValuationHistory(valuationsMatch[1], ownerId));
    }
    const insightMatch = path.match(/^insights\/bottles\/([^/]+)$/);
    if (insightMatch && method === 'GET') {
      return json(await backend.insights.getBottleInsight(insightMatch[1], ownerId));
    }

    // Analytics / alertes
    if (path === 'analytics/portfolio' && method === 'GET') {
      return json(await backend.analytics.getPortfolioAnalytics(ownerId));
    }
    if (path === 'alerts' && method === 'GET') {
      return json(await backend.alerts.getAlerts(ownerId));
    }

    // Stockage (#85)
    if (path === 'storage/warehouses' && method === 'GET') {
      return json(backend.storage.listWarehouses());
    }
    if (path === 'storage/sellable' && method === 'GET') {
      return json(await backend.storage.getSellableInPlace(ownerId));
    }
    const custodyMatch = path.match(/^storage\/bottles\/([^/]+)\/custody$/);
    if (custodyMatch && method === 'PUT') {
      const body = await validateDto(AssignCustodyDto, await readJsonBody(request));
      return json(
        await backend.storage.assignCustody(
          custodyMatch[1],
          body.type as never,
          typeof body.warehouseId === 'string' ? body.warehouseId : undefined,
          ownerId,
        ),
      );
    }

    // IA (#88)
    if (path === 'ai/query' && method === 'POST') {
      await limitShared('ai/query', ownerId);
      const body = await validateDto(NlQueryDto, await readJsonBody(request));
      return json(await backend.nlQuery.execute(body.question, ownerId));
    }
    const narrativeMatch = path.match(/^ai\/reports\/([^/]+)\/succession-narrative$/);
    if (narrativeMatch && method === 'GET') {
      const report = await backend.reports.getReport(narrativeMatch[1], sessionUser);
      return json(backend.narrative.generate(report));
    }

    // Rapports (#78)
    if (path === 'reports' && method === 'POST') {
      return json(await backend.reports.createReport(sessionUser), 201);
    }
    if (path === 'reports' && method === 'GET') {
      return json(await backend.reports.listReports(sessionUser));
    }
    const reportReviewMatch = path.match(/^reports\/([^/]+)\/(certify|reject)$/);
    if (reportReviewMatch && method === 'POST') {
      const admin = requireAdmin();
      if (admin instanceof NextResponse) return admin;
      const body = await validateDto(ReviewReportDto, await readJsonBody(request));
      return json(
        await backend.reports.review(
          reportReviewMatch[1],
          admin,
          reportReviewMatch[2] === 'certify' ? 'certifie' : 'rejete',
          body.accreditation,
          typeof body.comment === 'string' ? body.comment : undefined,
        ),
      );
    }
    const reportMatch = path.match(/^reports\/([^/]+)$/);
    if (reportMatch && method === 'GET') {
      const report = await backend.reports.getReport(reportMatch[1], sessionUser);
      return json({
        ...report,
        signatureValid: report.review ? backend.reports.verifySignature(report) : null,
      });
    }

    // Scan (#OCR) — reconnaissance d'étiquette
    if (path === 'ocr/scan' && method === 'POST') {
      await limitShared('ocr/scan', ownerId);
      const upload = await readImageUpload(request);
      if (upload instanceof NextResponse) return upload;
      const result = await backend.ocr.scanLabel(upload.buffer);
      return json({
        success: true,
        message: 'Wine bottle scanned successfully',
        scanResult: result,
        timestamp: new Date().toISOString(),
      });
    }
    // Cote d'une cuvée choisie après le scan, par l'identifiant du vin (#209).
    // L'ajout direct sans validation (`scan-and-add`) n'existe plus.
    if (path === 'ocr/cote' && method === 'GET') {
      const query = await validateDto(ScanQuoteQueryDto, Object.fromEntries(request.nextUrl.searchParams.entries()));
      return json(await backend.ocr.quoteWine(query.wineId, query.millesime, query.format ?? null));
    }

    // Admin
    if (path === 'admin/stats' && method === 'GET') {
      const admin = requireAdmin();
      if (admin instanceof NextResponse) return admin;
      return json(await backend.admin.getStats());
    }

    return json({ statusCode: 404, message: `Cannot ${method} /api/${path}` }, 404);
  } catch (error) {
    return errorToResponse(error);
  }
}

type RouteContext = { params: Promise<{ path: string[] }> };

async function handle(request: NextRequest, context: RouteContext): Promise<NextResponse> {
  if (!isEmbeddedBackend()) return json({ statusCode: 404, message: 'Not found' }, 404);
  const { path } = await context.params;
  try { return await dispatch(request, path ?? []); } catch (error) { return errorToResponse(error); }
}

export { handle as GET, handle as POST, handle as PUT, handle as PATCH, handle as DELETE };
