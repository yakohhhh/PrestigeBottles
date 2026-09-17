// @vitest-environment node
import { describe, expect, it } from "vitest";
import { contentSecurityPolicy, securityHeaders } from "../lib/security-headers";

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

  it("keeps Stripe frames, approved images, camera previews and the same-origin API available", () => {
    const policy = contentSecurityPolicy(production);
    expect(directive(policy, "frame-src")).toContain("https://hooks.stripe.com");
    expect(directive(policy, "frame-src")).toContain("https://*.js.stripe.com");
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
    expect(headers["Strict-Transport-Security"]).toBe("max-age=63072000; includeSubDomains; preload");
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
