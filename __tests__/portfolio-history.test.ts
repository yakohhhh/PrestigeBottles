// @vitest-environment node
import { describe, expect, it } from "vitest";
import type { Bottle, ValuationVersion } from "@/lib/api";
import { buildPortfolioHistory, historyChangePct } from "@/components/dashboard/portfolio-history";

function bottle(id: string, quantite: number): Bottle {
  return {
    id,
    nom: id,
    appellation: "",
    region: "Bordeaux",
    millesime: "2015",
    quantite,
    valeurUnitaire: 0,
    confiance: 0,
    liquidite: 0,
    tendance12m: 0,
    addedAt: "2026-01-01T00:00:00Z",
  };
}

function version(bottleId: string, n: number, recordedAt: string, mid: number, lastConfirmedAt = recordedAt): ValuationVersion {
  return {
    version: n,
    bottleId,
    recordedAt,
    lastConfirmedAt,
    inputsHash: "h",
    evidenceHash: "e",
    basis: "ventes-comparables",
    estimatedLow: mid * 0.9,
    estimatedMid: mid,
    estimatedHigh: mid * 1.1,
    conditionMultiplier: 1,
    sources: [],
    comparableRefs: [],
  };
}

describe("buildPortfolioHistory", () => {
  it("additionne la dernière valorisation connue de chaque bouteille × quantité, sans interpoler", () => {
    const points = buildPortfolioHistory([
      { bottle: bottle("a", 2), versions: [version("a", 1, "2026-01-10T08:00:00Z", 100), version("a", 2, "2026-03-01T08:00:00Z", 120)] },
      { bottle: bottle("b", 1), versions: [version("b", 1, "2026-02-01T08:00:00Z", 500)] },
    ]);
    expect(points).toEqual([
      { date: "2026-01-10", value: 200 },
      { date: "2026-02-01", value: 700 },
      { date: "2026-03-01", value: 740 },
    ]);
    expect(historyChangePct(points)).toBeCloseTo(270);
  });

  it("ajoute un point quand une valorisation est reconfirmée à l'identique", () => {
    const points = buildPortfolioHistory([
      { bottle: bottle("a", 1), versions: [version("a", 1, "2026-01-10T08:00:00Z", 100, "2026-02-10T08:00:00Z")] },
    ]);
    expect(points).toEqual([
      { date: "2026-01-10", value: 100 },
      { date: "2026-02-10", value: 100 },
    ]);
  });

  it("renvoie une série vide sans historique (gabarit « en cours de constitution »)", () => {
    expect(buildPortfolioHistory([])).toEqual([]);
    expect(buildPortfolioHistory([{ bottle: bottle("a", 1), versions: [] }])).toEqual([]);
    expect(historyChangePct([])).toBeNull();
  });
});
