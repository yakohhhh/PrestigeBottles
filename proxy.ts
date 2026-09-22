import { NextRequest, NextResponse } from "next/server";
import { contentSecurityPolicy } from "./lib/security-headers";
import { SESSION_COOKIE, verifySessionToken } from "./lib/auth/session";

const PROTECTED_PREFIXES = ["/dashboard", "/admin"];

function isProtectedPath(pathname: string): boolean {
  return PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

/**
 * - Sécurité HTTP (#101) : CSP avec nonce frais + Cache-Control sur toutes les
 *   pages, y compris les redirections émises ici.
 * - Protection des routes (#23 / #32) : /dashboard/* et /admin/* exigent une
 *   session valide, /admin/* le rôle `admin` ; /login et /register redirigent
 *   vers le dashboard si déjà connecté.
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

  const secure = (response: NextResponse) => {
    response.headers.set("Content-Security-Policy", policy);
    response.headers.set("Cache-Control", "private, no-store, max-age=0");
    return response;
  };

  const { pathname, search } = request.nextUrl;
  const isAuthPage = pathname === "/login" || pathname === "/register";

  if (isAuthPage || isProtectedPath(pathname)) {
    const token = request.cookies.get(SESSION_COOKIE)?.value;
    const session = await verifySessionToken(token);

    if (isAuthPage) {
      if (session) {
        return secure(NextResponse.redirect(new URL("/dashboard", request.url)));
      }
    } else if (!session) {
      const loginUrl = new URL("/login", request.url);
      loginUrl.searchParams.set("redirect", pathname + search);
      const response = secure(NextResponse.redirect(loginUrl));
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
  matcher: ["/((?!api(?:/|$)|backend-api(?:/|$)|_next/|.*\\.(?:png|jpg|jpeg|svg|webp|gif|ico|woff2?|mp4|webm)$).*)"],
};
