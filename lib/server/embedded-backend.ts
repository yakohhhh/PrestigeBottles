/**
 * Backend embarqué pour les déploiements serverless (Vercel) — le serveur
 * NestJS ne peut pas tourner en processus long sur Vercel, donc les MÊMES
 * services métier sont instanciés dans le runtime Node de Next et servis par
 * `app/api/embedded/[...path]/route.ts` via le rewrite `/backend-api/*`.
 *
 * Limites (documentées dans docs/deployment.md) : état en mémoire par
 * instance de fonction — adapté à la démo ; pour un état durable, déployer le
 * backend NestJS (BACKEND_ORIGIN/BACKEND_INTERNAL_URL) ou brancher une base.
 */
import { JwtService } from '@nestjs/jwt';
import { AdminService } from '@/backend/src/admin/admin.service';
import { AlertsService } from '@/backend/src/alerts/alerts.service';
import { AnalyticsService } from '@/backend/src/analytics/analytics.service';
import { AuthService } from '@/backend/src/auth/auth.service';
import { sharedLoginLockout } from '@/backend/src/auth/login-lockout';
import { AUTH_SECRET, TOKEN_TTL } from '@/backend/src/auth/constants';
import { UsersService } from '@/backend/src/auth/users.service';
import { BottlesService } from '@/backend/src/bottles/bottles.service';
import { CartService } from '@/backend/src/cart/cart.service';
import { InsightsService } from '@/backend/src/insights/insights.service';
import { MarketValuationService } from '@/backend/src/market/market-valuation.service';
import { ValuationHistoryService } from '@/backend/src/market/valuation-history.service';
import { LocalSnapshotSource } from '@/backend/src/market/sources/local-snapshot.source';
import { NlQueryService } from '@/backend/src/ai/nl-query.service';
import { SuccessionNarrativeService } from '@/backend/src/ai/succession-narrative.service';
import { OcrService } from '@/backend/src/ocr/ocr.service';
import { ProductsService } from '@/backend/src/products/products.service';
import { ReportsService } from '@/backend/src/reports/reports.service';
import { ScanAndAddService } from '@/backend/src/scan-and-add/scan-and-add.service';
import { StorageService } from '@/backend/src/storage/storage.service';

export interface EmbeddedBackend {
  users: UsersService;
  auth: AuthService;
  bottles: BottlesService;
  products: ProductsService;
  market: MarketValuationService;
  history: ValuationHistoryService;
  insights: InsightsService;
  analytics: AnalyticsService;
  alerts: AlertsService;
  storage: StorageService;
  reports: ReportsService;
  nlQuery: NlQueryService;
  narrative: SuccessionNarrativeService;
  ocr: OcrService;
  scanAndAdd: ScanAndAddService;
  admin: AdminService;
  cart: CartService;
}

export { isEmbeddedBackend } from './embedded-mode';

function build(): EmbeddedBackend {
  const users = new UsersService();
  const jwt = new JwtService({ secret: AUTH_SECRET, signOptions: { expiresIn: TOKEN_TTL } });
  // Verrou anti brute-force partagé avec les routes de connexion Next (#63).
  const auth = new AuthService(users, jwt, sharedLoginLockout());
  const bottles = new BottlesService();
  const products = new ProductsService();
  const market = new MarketValuationService([new LocalSnapshotSource()]);
  const history = new ValuationHistoryService();
  const insights = new InsightsService(bottles, market, history);
  const analytics = new AnalyticsService(bottles, market);
  const alerts = new AlertsService(bottles, market);
  const storage = new StorageService(bottles);
  const reports = new ReportsService(bottles, insights);
  const nlQuery = new NlQueryService(bottles, insights);
  const narrative = new SuccessionNarrativeService();
  const ocr = new OcrService(market);
  const scanAndAdd = new ScanAndAddService(ocr, bottles, market);
  const admin = new AdminService(bottles, users);
  const cart = new CartService();

  return {
    users, auth, bottles, products, market, history, insights, analytics, alerts,
    storage, reports, nlQuery, narrative, ocr, scanAndAdd, admin, cart,
  };
}

/** Singleton par instance de fonction (survit aux invocations chaudes et au HMR). */
export function getEmbeddedBackend(): EmbeddedBackend {
  const holder = globalThis as typeof globalThis & { __pbEmbeddedBackend?: EmbeddedBackend };
  holder.__pbEmbeddedBackend ??= build();
  return holder.__pbEmbeddedBackend;
}
