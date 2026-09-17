import { NextRequest, NextResponse } from "next/server";
import { contentSecurityPolicy } from "./lib/security-headers";

export function proxy(request: NextRequest) {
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
  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", policy);
  response.headers.set("Cache-Control", "private, no-store, max-age=0");
  return response;
}

export const config = {
  matcher: ["/((?!api(?:/|$)|backend-api(?:/|$)|_next/|.*\\.(?:png|jpg|jpeg|svg|webp|gif|ico|woff2?|mp4|webm)$).*)"],
};
