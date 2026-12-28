import { NextRequest, NextResponse } from "next/server";
import { contentSecurityPolicy } from "./lib/security-headers";
import { SESSION_COOKIE, verifySessionToken } from "./lib/auth/session";
import { usesSupabaseAuth, supabaseUser } from "./backend/src/auth/supabase-auth";
import { boundedCookieOptions, createSupabaseServerClient } from "./lib/supabase/server";
import type { CookieOptions } from '@supabase/ssr';
import type { SessionUser } from './lib/auth/session';
import { RESET_PASSWORD_PATH } from "./lib/safe-callback-url";
import { isFrozenPage } from "./lib/features";
import { apiErrorBody } from '@/backend/src/common/api-error-catalog';
import { requestLocale } from '@/lib/server/request-lang';

// /reset-password : session de récupération ouverte par le lien reçu par e-mail (#24).
const PROTECTED_PREFIXES = ["/dashboard", "/admin", RESET_PASSWORD_PATH];

function underPrefix(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

function isProtectedPath(pathname: string): boolean {
  return PROTECTED_PREFIXES.some((prefix) => underPrefix(pathname, prefix));
}

/**
 * - Sécurité HTTP (#101) : CSP avec nonce frais + Cache-Control sur toutes les
 *   pages, y compris les redirections émises ici.
 * - Protection des routes (#23 / #32) : /dashboard/* et /admin/* exigent une
 *   session valide, /admin/* le rôle `admin` ; /login et /register redirigent
 *   vers le dashboard si déjà connecté.
 * - /reset-password (#24) exige la session ouverte par le lien reçu par e-mail ;
 *   sans session, renvoi vers /forgot-password pour demander un nouveau lien.
 */
export async function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString("base64");
  const development = process.env.NODE_ENV === "development";
  const policy = contentSecurityPolicy({
    development,
    apiBaseUrl: process.env.NEXT_PUBLIC_API_BASE_URL,
    devOrigins: ["localhost", "127.0.0.1", request.nextUrl.hostname],
  }, nonce);
  const requestHeaders = new Headers(request.headers);
  // Never trust a nonce or policy provided by the caller.
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", policy);

  const refreshedCookies = new Map<string, { name: string; value: string; options: CookieOptions }>();

  const secure = (response: NextResponse) => {
    const api = /^\/(api|backend-api)(\/|$)/.test(request.nextUrl.pathname);
    response.headers.set("Content-Security-Policy", api ? "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'" : policy);
    response.headers.set("Cache-Control", "private, no-store, max-age=0");
    response.headers.set('Pragma', 'no-cache');
    response.headers.set('Expires', '0');
    refreshedCookies.forEach(({ name, value, options }) => response.cookies.set(name, value, boundedCookieOptions(options)));
    return response;
  };

  const { pathname, search } = request.nextUrl;
  const isAuthPage = pathname === "/login" || pathname === "/register";

  // Module gelé (#210) : page redirigée.
  if (isFrozenPage(pathname)) {
    return secure(NextResponse.redirect(new URL(underPrefix(pathname, "/dashboard") ? "/dashboard" : "/", request.url)));
  }

  // Session Supabase résolue seulement là où elle sert : pages protégées, pages de
  // connexion et API. Les pages publiques n'appellent pas Supabase (ni rafraîchissement
  // de jeton) : moins de latence, et moins de requêtes comptées dans les limites
  // par IP que Supabase applique à l'IP du serveur.
  // /forgot-password : sa mise en page lit la session, qu'un composant serveur ne peut pas rafraîchir.
  const needsSession = isAuthPage || pathname === "/forgot-password" || isProtectedPath(pathname) || /^\/(api|backend-api)(\/|$)/.test(pathname);
  let supabaseSession: SessionUser | null = null;
  if (usesSupabaseAuth() && needsSession) {
    try {
      const client = createSupabaseServerClient({
        getAll: () => request.cookies.getAll(),
        setAll: (values) => values.forEach((cookie) => {
          request.cookies.set(cookie.name, cookie.value);
          refreshedCookies.set(cookie.name, cookie);
        }),
      });
      const { data, error } = await client.auth.getUser();
      if (!error && data.user && !data.user.is_anonymous && data.user.email_confirmed_at) supabaseSession = supabaseUser(data.user);
      // Both the current route and the browser must receive the rotated tokens.
      requestHeaders.set('cookie', request.cookies.toString());
    } catch {
      return secure(NextResponse.json(apiErrorBody('authentification-indisponible', {}, { lang: requestLocale(request) }), { status: 503 }));
    }
  }

  if (isAuthPage || isProtectedPath(pathname)) {
    const token = request.cookies.get(SESSION_COOKIE)?.value;
    const session = usesSupabaseAuth() ? supabaseSession : await verifySessionToken(token);

    if (isAuthPage) {
      if (session) {
        return secure(NextResponse.redirect(new URL("/dashboard", request.url)));
      }
    } else if (!session) {
      let target: URL;
      if (underPrefix(pathname, RESET_PASSWORD_PATH)) {
        // Sans session, le lien de réinitialisation a expiré ou a été ouvert dans
        // un autre navigateur : se connecter n'y changerait rien. On propose
        // directement d'en demander un nouveau.
        target = new URL("/forgot-password", request.url);
        target.searchParams.set("error", "link_invalid");
      } else {
        target = new URL("/login", request.url);
        target.searchParams.set("redirect", pathname + search);
      }
      const response = secure(NextResponse.redirect(target));
      if (token) {
        // Cookie invalide ou expiré : on le purge.
        response.cookies.delete(SESSION_COOKIE);
      }
      return response;
    } else if (pathname.startsWith("/admin") && session.role !== "admin") {
      return secure(NextResponse.redirect(new URL("/dashboard", request.url)));
    }
  }

  return secure(NextResponse.next({ request: { headers: requestHeaders } }));
}

export const config = {
  matcher: ["/((?!_next/|.*\\.(?:png|jpg|jpeg|svg|webp|gif|ico|woff2?|mp4|webm)$).*)"],
};
