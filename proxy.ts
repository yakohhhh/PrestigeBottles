import NextAuth from "next-auth";
import { NextResponse } from "next/server";
import { authConfig } from "@/auth.config";
import { contentSecurityPolicy } from "./lib/security-headers";

// Next.js n'autorise qu'UN seul proxy (ex-"middleware") par application. Ce
// fichier fusionne donc deux responsabilités :
//   1. la protection des routes /dashboard (ticket #23) ;
//   2. l'injection des en-têtes de sécurité / du nonce CSP (PR #101).
//
// Il est instancié avec la config edge-safe (SANS adapter Prisma ni bcrypt),
// car le proxy tourne sur le runtime Edge.
const { auth } = NextAuth(authConfig);

// À noter : dès qu'on passe une fonction à `auth()`, NextAuth n'applique plus
// lui-même le callback `authorized` — c'est à nous de décider de la redirection.
// La logique de protection vit donc ici, et nulle part ailleurs.
export default auth((request) => {
  const { nextUrl } = request;
  const isLoggedIn = Boolean(request.auth?.user);
  const isOnDashboard = nextUrl.pathname.startsWith("/dashboard");

  const nonce = Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString("base64");
  const development = process.env.NODE_ENV === "development";
  const policy = contentSecurityPolicy({
    development,
    apiBaseUrl: process.env.NEXT_PUBLIC_API_BASE_URL,
    devOrigins: ["localhost", "127.0.0.1", nextUrl.hostname],
  }, nonce);

  // Non connecté sur le dashboard → /login, en conservant la destination
  // initiale dans callbackUrl pour y revenir après connexion.
  if (isOnDashboard && !isLoggedIn) {
    const signInUrl = nextUrl.clone();
    signInUrl.pathname = "/login";
    signInUrl.search = "";
    signInUrl.searchParams.set("callbackUrl", `${nextUrl.pathname}${nextUrl.search}`);
    const redirect = NextResponse.redirect(signInUrl);
    redirect.headers.set("Cache-Control", "private, no-store, max-age=0");
    return redirect;
  }

  const requestHeaders = new Headers(request.headers);
  // Never trust a nonce or policy provided by the caller.
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", policy);
  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", policy);
  response.headers.set("Cache-Control", "private, no-store, max-age=0");
  return response;
});

export const config = {
  matcher: ["/((?!api(?:/|$)|backend-api(?:/|$)|_next/|.*\\.(?:png|jpg|jpeg|svg|webp|gif|ico|woff2?|mp4|webm)$).*)"],
};
