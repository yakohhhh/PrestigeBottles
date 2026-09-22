// @vitest-environment node
import { afterEach, expect, it, vi } from "vitest";
import { getApiBase } from "../lib/api-base";

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

it("uses the same-origin proxy in production even on a local machine", () => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("NEXT_PUBLIC_API_BASE_URL", "");
  vi.stubGlobal("window", { location: { hostname: "localhost" } });
  expect(getApiBase()).toBe("/backend-api");
});

it("uses the same-origin proxy in development too (HttpOnly session cookie)", () => {
  // La session est un cookie HttpOnly transmis uniquement en same-origin : un
  // appel direct vers :3001 (cross-origin) arriverait non authentifié. Le
  // proxy /backend-api couvre aussi l'accès LAN (rewrite vers le backend local).
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("NEXT_PUBLIC_API_BASE_URL", "");
  vi.stubGlobal("window", { location: { hostname: "192.168.1.42" } });
  expect(getApiBase()).toBe("/backend-api");
});

it("preserves an explicitly configured API base", () => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("NEXT_PUBLIC_API_BASE_URL", " https://api.example.com/v1/ ");
  expect(getApiBase()).toBe("https://api.example.com/v1");
});
