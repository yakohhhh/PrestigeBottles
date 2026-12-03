/**
 * Backend embarqué pour les déploiements serverless (Vercel) — le serveur
 * NestJS ne peut pas tourner en processus long sur Vercel, donc les MÊMES
 * services métier sont instanciés dans le runtime Node de Next et servis par
 * `app/api/embedded/[...path]/route.ts` via le rewrite `/backend-api/*`.
 *
 * Persistance (docs/database.md) : chaque service choisit son dépôt à la
 * construction — Supabase quand `SUPABASE_SECRET_KEY` est fournie (et, pour
 * les données personnelles, l'authentification Supabase active), sinon la
 * mémoire de l'instance, perdue au redémarrage et non partagée.
 */
import { JwtService } from '@nestjs/jwt';
import { AccountService } from '@/backend/src/account/account.service';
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
import { ListingsService } from '@/backend/src/listings/listings.service';
import { startMarketAutoSync } from '@/backend/src/market-data/auto-sync';
import { getMarketDataServices } from '@/backend/src/market-data/create-services';
import { MarketValuationService } from '@/backend/src/market/market-valuation.service';
import { ValuationHistoryService } from '@/backend/src/market/valuation-history.service';
import { createMarketSources } from '@/backend/src/market/sources';
import { NlQueryService } from '@/backend/src/ai/nl-query.service';
import { SuccessionNarrativeService } from '@/backend/src/ai/succession-narrative.service';
import { OcrService } from '@/backend/src/ocr/ocr.service';
import { ProductsService } from '@/backend/src/products/products.service';
import { ReportsService } from '@/backend/src/reports/reports.service';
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
  admin: AdminService;
  cart: CartService;
  listings: ListingsService;
  account: AccountService;
}

export { isEmbeddedBackend } from './embedded-mode';

function build(): EmbeddedBackend {
  const users = new UsersService();
  const jwt = new JwtService({ secret: AUTH_SECRET, signOptions: { expiresIn: TOKEN_TTL } });
  // Verrou anti brute-force partagé avec les routes de connexion Next (#63).
  const auth = new AuthService(users, jwt, sharedLoginLockout());
  const bottles = new BottlesService();
  const products = new ProductsService();
  // Mêmes sources que MarketModule : jeu local + ventes ingérées quand la base est configurée.
  const sources = createMarketSources();
  const market = new MarketValuationService(sources);
  const history = new ValuationHistoryService();
  // Mêmes sources que le moteur : la fiche bouteille reçoit le millésime qui a fait la cote.
  const insights = new InsightsService(bottles, market, history, sources);
  // Mêmes sources : une bouteille au rapprochement à confirmer n'entre pas dans la valeur de marché (#254).
  const analytics = new AnalyticsService(bottles, market, sources);
  const alerts = new AlertsService(bottles, market);
  const storage = new StorageService(bottles);
  const reports = new ReportsService(bottles, insights);
  const nlQuery = new NlQueryService(bottles, insights);
  const narrative = new SuccessionNarrativeService();
  const ocr = new OcrService(market);
  const admin = new AdminService(bottles, users);
  const cart = new CartService();
  const listings = new ListingsService(bottles);
  const account = new AccountService(users, bottles, history, reports, cart, listings);
  // Mode mémoire : la première synchronisation de marché part dès la
  // construction, sans attendre un appel /market ; la valorisation l'attend
  // si le stockage est encore vide (MemoryObservationsSource, #193).
  startMarketAutoSync(getMarketDataServices(), { origin: 'next' });

  return {
    users, auth, bottles, products, market, history, insights, analytics, alerts,
    storage, reports, nlQuery, narrative, ocr, admin, cart, listings, account,
  };
}

/** Singleton par instance de fonction (survit aux invocations chaudes et au HMR). */
export function getEmbeddedBackend(): EmbeddedBackend {
  const holder = globalThis as typeof globalThis & { __pbEmbeddedBackend?: EmbeddedBackend };
  holder.__pbEmbeddedBackend ??= build();
  return holder.__pbEmbeddedBackend;
}
