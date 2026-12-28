import { describe, expect, it } from "vitest";
import { evaluateProduction, MAX_SYNC_AGE_HOURS } from "@/scripts/production-check.mjs";

const NOW = Date.parse("2026-12-28T12:00:00Z");
const HEADERS = new Headers({
  "content-security-policy": "default-src 'self'",
  "strict-transport-security": "max-age=63072000",
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY",
  "referrer-policy": "strict-origin-when-cross-origin",
});
const healthy = () => ({
  health: { status: "ok" },
  overview: { storage: "supabase", totals: { observations: 539 }, sources: [{ id: "lwin", lastSyncAt: "2026-12-28T02:30:00Z", consecutiveFailures: 0 }] },
  headers: HEADERS,
  now: NOW,
});

describe("contrôle horaire de la production (#161)", () => {
  it("ne signale rien quand tout va bien", () => {
    expect(evaluateProduction(healthy())).toEqual([]);
  });

  it("signale un stockage en mémoire, sans observation", () => {
    const input = healthy();
    input.overview = { ...input.overview, storage: "memoire", totals: { observations: 0 } };
    expect(evaluateProduction(input).join("\n")).toMatch(/stockage « memoire »[\s\S]*aucune observation/);
  });

  it(`signale une synchronisation de plus de ${MAX_SYNC_AGE_HOURS} h, pas une plus récente`, () => {
    const stale = healthy();
    stale.overview.sources[0].lastSyncAt = "2026-12-25T00:00:00Z";
    expect(evaluateProduction(stale)).toEqual([expect.stringMatching(/dernière synchronisation/)]);
    const recent = healthy();
    recent.overview.sources[0].lastSyncAt = "2026-12-26T13:00:00Z";
    expect(evaluateProduction(recent)).toEqual([]);
  });

  it("signale une source en échec deux fois de suite, pas une seule fois", () => {
    const twice = healthy();
    twice.overview.sources.push({ id: "setdart", lastSyncAt: "2026-12-28T02:30:00Z", consecutiveFailures: 2 });
    expect(evaluateProduction(twice)).toEqual(["source « setdart » : 2 échecs de suite"]);
    const once = healthy();
    once.overview.sources[0].consecutiveFailures = 1;
    expect(evaluateProduction(once)).toEqual([]);
  });

  it("signale une santé en erreur, une vue d'ensemble absente et un en-tête manquant", () => {
    const headers = new Headers(HEADERS);
    headers.delete("x-frame-options");
    const problems = evaluateProduction({ health: { status: "error" }, overview: null, headers, now: NOW });
    expect(problems).toEqual([expect.stringMatching(/^santé/), expect.stringMatching(/market\/overview/), "en-tête x-frame-options absent de la page d'accueil"]);
  });
});
