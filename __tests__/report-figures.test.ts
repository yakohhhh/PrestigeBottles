import { describe, expect, it } from "vitest";
import { reportMarketTotal } from "@/lib/report-figures";
import { formatEur, PLACEHOLDER } from "@/components/dashboard/format";
import type { ReportLine } from "@/lib/api";

const line = (valeurUnitaireMarche: number | null): ReportLine => ({
  bottleId: "b1", nom: "Pingus", millesime: "2015", region: "RiberaDelDuero", quantite: 2,
  valeurUnitaireMarche, basis: valeurUnitaireMarche === null ? "donnees-insuffisantes" : "ventes-comparables",
  confidenceLevel: "faible", authenticityVerdict: "ok",
});

describe("valeur d'un rapport (#266)", () => {
  it("affiche « — » et non « 0 € » quand aucune ligne n'a de cote", () => {
    const report = { lines: [line(null), line(null)], totalMarketValue: 0 };
    expect(reportMarketTotal(report)).toBeNull();
    expect(formatEur(reportMarketTotal(report))).toBe(PLACEHOLDER);
  });

  it("garde le total dès qu'une ligne est cotée", () => {
    expect(reportMarketTotal({ lines: [line(null), line(600)], totalMarketValue: 1200 })).toBe(1200);
  });
});
