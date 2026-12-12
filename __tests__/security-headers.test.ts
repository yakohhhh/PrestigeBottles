// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { contentSecurityPolicy, securityHeaders } from "../lib/security-headers";
import { API_PERMISSIONS_POLICY } from "../backend/src/common/api-security-headers";

const production = { development: false };
const directive = (policy: string, name: string) => policy.split("; ").find((part) => part.startsWith(name + " "))!;

describe("production security policy", () => {
  it("authorizes nonce scripts without allowing arbitrary inline scripts or eval", () => {
    const policy = contentSecurityPolicy(production, "test-nonce");
    const scripts = directive(policy, "script-src");
    expect(scripts).toContain("'nonce-test-nonce'");
    expect(scripts).toContain("'strict-dynamic'");
    expect(scripts).not.toMatch(/unsafe-inline|unsafe-eval/);
    expect(policy).toContain("script-src-attr 'none'");
    expect(policy).toContain("frame-ancestors 'none'");
    expect(policy).toContain("object-src 'none'");
    expect(policy).toContain("base-uri 'none'");
  });

  it("drops Stripe (#210) and keeps approved images, camera previews and the same-origin API available", () => {
    const policy = contentSecurityPolicy(production);
    expect(policy).not.toMatch(/stripe/i);
    expect(directive(policy, "frame-src")).toBe("frame-src 'none'");
    expect(directive(policy, "form-action")).toBe("form-action 'self'");
    expect(directive(policy, "img-src")).toContain("https://images.unsplash.com");
    expect(directive(policy, "img-src")).toContain("data: blob:");
    expect(directive(policy, "media-src")).toContain("blob:");
    expect(directive(policy, "connect-src")).toContain("'self'");
    expect(directive(policy, "connect-src")).not.toMatch(/localhost|127\.0\.0\.1|ws:/);
  });

  it("only adds the explicit API origin, never paths or credentials", () => {
    const policy = contentSecurityPolicy({ ...production, apiBaseUrl: "https://api.example.com/v1/" });
    expect(directive(policy, "connect-src")).toContain("https://api.example.com");
    expect(policy).not.toContain("/v1");
    expect(() => contentSecurityPolicy({ ...production, apiBaseUrl: "http://api.example.com" })).toThrow();
    expect(() => contentSecurityPolicy({ ...production, apiBaseUrl: "https://user:pass@api.example.com" })).toThrow();
    expect(() => contentSecurityPolicy({ ...production, apiBaseUrl: "//api.example.com" })).toThrow();
    expect(contentSecurityPolicy({ ...production, apiBaseUrl: "/backend-api" })).toBe(contentSecurityPolicy(production));
  });

  it("allows the scanner camera while denying unused permissions", () => {
    const headers = Object.fromEntries(securityHeaders(production).map(({ key, value }) => [key, value]));
    expect(headers["Permissions-Policy"]).toContain("camera=(self)");
    expect(headers["Permissions-Policy"]).toContain("microphone=()");
    expect(headers["Permissions-Policy"]).toContain("geolocation=()");
    expect(headers["Permissions-Policy"]).toContain("payment=()");
    expect(headers["Permissions-Policy"]).not.toMatch(/stripe/i);
    expect(headers["Strict-Transport-Security"]).toBe("max-age=63072000; includeSubDomains; preload");
  });

  it("denies on NestJS API responses every feature the page policy governs (#265)", () => {
    const features = (policy: string) => policy.split(", ").map((entry) => entry.split("=")[0]);
    const pages = Object.fromEntries(securityHeaders(production).map(({ key, value }) => [key, value]))["Permissions-Policy"];
    expect(features(API_PERMISSIONS_POLICY)).toEqual(features(pages));
    expect(API_PERMISSIONS_POLICY.split(", ").every((entry) => entry.endsWith("=()"))).toBe(true);
  });

  it("keeps HMR/local API exceptions in development only", () => {
    const development = { development: true, devOrigins: ["192.168.1.42"] };
    const policy = contentSecurityPolicy(development, "test-nonce");
    expect(policy).toContain("'unsafe-eval'");
    expect(policy).toContain("http://192.168.1.42:3001");
    expect(policy).toContain("ws://192.168.1.42:*");
    expect(policy).not.toContain("upgrade-insecure-requests");
    expect(securityHeaders(development).some(({ key }) => key === "Strict-Transport-Security")).toBe(false);
    const prod = contentSecurityPolicy({ ...development, development: false });
    expect(prod).not.toContain("192.168");
    expect(prod).not.toContain("'unsafe-eval'");
  });
});

describe("Supabase Realtime (connect-src)", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("autorise l'origine HTTPS et WSS exacte du projet Supabase", () => {
    const policy = contentSecurityPolicy({ ...production, supabaseUrl: "https://abcd.supabase.co/" });
    const connect = directive(policy, "connect-src");
    expect(connect).toContain("https://abcd.supabase.co");
    expect(connect).toContain("wss://abcd.supabase.co");
    expect(connect).not.toMatch(/\*\.supabase\.co/);
    // Visuels du stockage Supabase.
    expect(directive(policy, "img-src")).toContain("https://abcd.supabase.co");
  });

  it("lit NEXT_PUBLIC_SUPABASE_URL par défaut", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://projet.supabase.co");
    const connect = directive(contentSecurityPolicy(production), "connect-src");
    expect(connect).toContain("https://projet.supabase.co");
    expect(connect).toContain("wss://projet.supabase.co");
  });

  it("n'ouvre rien sans URL, avec une URL invalide, des identifiants ou du HTTP en production", () => {
    const base = directive(contentSecurityPolicy({ ...production, supabaseUrl: null }), "connect-src");
    for (const supabaseUrl of ["", "pas une url", "https://user:pass@abcd.supabase.co", "http://abcd.supabase.co"]) {
      expect(directive(contentSecurityPolicy({ ...production, supabaseUrl }), "connect-src")).toBe(base);
    }
    expect(base).not.toContain("supabase");
  });

  it("accepte Supabase local (HTTP/WS) en développement uniquement", () => {
    const policy = contentSecurityPolicy({ development: true, supabaseUrl: "http://127.0.0.1:54321" });
    const connect = directive(policy, "connect-src");
    expect(connect).toContain("http://127.0.0.1:54321");
    expect(connect).toContain("ws://127.0.0.1:54321");
  });
});
