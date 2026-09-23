// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getTrustedClientIp } from "@/lib/auth/client-ip";

function req(headers: Record<string, string>) {
  return { headers: new Headers(headers) };
}

beforeEach(() => vi.stubEnv("VERCEL", "1"));
afterEach(() => vi.unstubAllEnvs());

describe("getTrustedClientIp (revue PR #103, P1.2)", () => {
  it("ignore un X-Forwarded-For fourni par le client (contournement du rate limiting)", () => {
    // Reproduction de la revue : 8 valeurs différentes ne doivent plus donner
    // 8 identités différentes au limiteur.
    const spoofed = ["1.2.3.4", "5.6.7.8", "9.9.9.9"].map((ip) =>
      getTrustedClientIp(req({ "x-forwarded-for": ip })),
    );
    expect(new Set(spoofed).size).toBe(1);
    expect(spoofed[0]).toBe("127.0.0.1");
  });

  it("utilise x-real-ip posé par la plateforme", () => {
    expect(getTrustedClientIp(req({ "x-real-ip": "203.0.113.7" }))).toBe("203.0.113.7");
    expect(getTrustedClientIp(req({ "x-real-ip": "2001:db8::1" }))).toBe("2001:db8::1");
  });

  it("rejette une valeur x-real-ip malformée", () => {
    expect(getTrustedClientIp(req({ "x-real-ip": "evil, 1.2.3.4" }))).toBe("127.0.0.1");
    expect(getTrustedClientIp(req({ "x-real-ip": "<script>" }))).toBe("127.0.0.1");
  });

  it("ignore les headers hors plateforme de confiance", () => {
    vi.stubEnv("VERCEL", "");
    vi.stubEnv("TRUST_PROXY_HEADERS", "");
    expect(getTrustedClientIp(req({ "x-real-ip": "203.0.113.7" }))).toBe("127.0.0.1");
  });

  it.each(["::::", "....", "999.999.999.999"])("rejette %s", (ip) => {
    expect(getTrustedClientIp(req({ "x-real-ip": ip }))).toBe("127.0.0.1");
  });

  it("retombe sur loopback sans en-tête plateforme (dev local)", () => {
    expect(getTrustedClientIp(req({}))).toBe("127.0.0.1");
  });
});
