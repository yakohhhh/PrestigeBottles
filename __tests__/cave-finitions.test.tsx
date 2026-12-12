import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import type { Bottle, PositionAnalytics } from "@/lib/api";
import { regionLabel } from "@/backend/src/shared/regions";
import { cellarCsv, DEFAULT_CELLAR_SORT, initialSortDirection, sortBottles } from "@/lib/cellar-table";

function bottle(id: string, nom: string, millesime: string, region: Bottle["region"] = "Bordeaux"): Bottle {
  return {
    id, nom, appellation: "AOC", region, millesime, quantite: 1, valeurUnitaire: Number(id) * 10,
    confiance: 0, liquidite: 0, tendance12m: 0, addedAt: "2026-12-01T00:00:00.000Z",
  };
}

const BOTTLES = [
  bottle("1", "Vega Sicilia", "2012", "RiberaDelDuero"),
  bottle("2", "Champagne Brut", "NV", "Champagne"),
  bottle("3", "Alión", "2016", "RiberaDelDuero"),
  bottle("4", "château Margaux", "2005"),
];

const cellar = { data: BOTTLES, error: null, loading: false, status: "live", updatedAt: null, refresh: vi.fn(), mutate: vi.fn() };
const analytics = { data: null, error: null, loading: false, status: "live", updatedAt: null, refresh: vi.fn(), mutate: vi.fn() };
vi.mock("@/lib/realtime", () => ({ useCellar: () => cellar, usePortfolioAnalytics: () => analytics }));

function position(bottleId: string, confidenceScore: number | null, liquidity: number | null, trend: number | null): PositionAnalytics {
  return { bottleId, confidenceScore, liquidity: { score: liquidity }, trend12m: { pct: trend } } as unknown as PositionAnalytics;
}

const POSITIONS = new Map([
  ["1", position("1", 80, 40, 5)],
  ["3", position("3", 60, null, -2)],
  ["4", position("4", null, 70, null)],
]);
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams() }));

describe("tri de la cave (#266)", () => {
  it("trie par nom de A à Z par défaut, sans tenir compte de la casse", () => {
    expect(DEFAULT_CELLAR_SORT).toEqual({ field: "nom", direction: "asc" });
    expect(initialSortDirection("nom")).toBe("asc");
    expect(sortBottles(BOTTLES, "nom", "asc").map((b) => b.nom)).toEqual(["Alión", "Champagne Brut", "château Margaux", "Vega Sicilia"]);
  });

  it("garde les « NV » en fin de liste dans les deux sens du tri par millésime", () => {
    expect(sortBottles(BOTTLES, "millesime", "desc").map((b) => b.millesime)).toEqual(["2016", "2012", "2005", "NV"]);
    expect(sortBottles(BOTTLES, "millesime", "asc").map((b) => b.millesime)).toEqual(["2005", "2012", "2016", "NV"]);
  });

  it("propose d'abord le plus grand chiffre pour les colonnes numériques", () => {
    expect(initialSortDirection("millesime")).toBe("desc");
    expect(initialSortDirection("valeur")).toBe("desc");
  });
});

describe("tri par scores calculés (#258 × #266)", () => {
  it("lit les scores des positions et range les inconnus après les connus en ordre décroissant", () => {
    expect(sortBottles(BOTTLES, "confiance", "desc", "fr", POSITIONS).map((b) => b.id)).toEqual(["1", "3", "2", "4"]);
    expect(sortBottles(BOTTLES, "liquidite", "desc", "fr", POSITIONS).map((b) => b.id)).toEqual(["4", "1", "2", "3"]);
    expect(sortBottles(BOTTLES, "tendance", "desc", "fr", POSITIONS).map((b) => b.id)).toEqual(["1", "3", "2", "4"]);
  });
});

describe("export CSV de la cave (#266)", () => {
  it("écrit les scores calculés, et une cellule vide quand ils sont inconnus", () => {
    const [header, ...rows] = cellarCsv(BOTTLES, (r) => regionLabel(r, "fr"), POSITIONS).split("\r\n");
    expect(header).toBe("nom,appellation,region,millesime,quantite,valeurUnitaire,confiance_donnees,liquidite_ventes_36m,tendance_12m_ventes_pct");
    expect(rows[0]?.endsWith(",80,40,5")).toBe(true);
    expect(rows[1]?.endsWith(",,,")).toBe(true);
    expect(rows[3]?.endsWith(",,70,")).toBe(true);
  });

  it("écrit le libellé des régions, pas leur code", () => {
    const csv = cellarCsv([bottle("1", "Pingus", "2015", "RiberaDelDuero"), bottle("2", "Vin", "2019", "Autre")], (r) => regionLabel(r, "fr"));
    expect(csv).toContain("Ribera del Duero");
    expect(csv).toContain("Autres régions");
    expect(csv).not.toContain("RiberaDelDuero");
    expect(csv.split("\r\n").slice(1).some((row) => row.split(",").includes("Autre"))).toBe(false);
  });
});

describe("page de la cave (#266)", () => {
  async function renderCave() {
    const { default: CavePage } = await import("@/app/(dashboard)/dashboard/cave/page");
    render(<CavePage />);
    return screen.findAllByRole("row");
  }

  it("affiche la cave triée de A à Z à l'ouverture", async () => {
    const rows = await renderCave();
    const names = rows.slice(1).map((row) => within(row).getAllByRole("cell")[0]?.textContent ?? "");
    expect(names[0]).toContain("Alión");
    expect(names[names.length - 1]).toContain("Vega Sicilia");
  });

  it("laisse la corbeille visible sans survol (écran tactile)", async () => {
    await renderCave();
    for (const button of screen.getAllByRole("button", { name: /supprimer/i })) {
      expect(button.className).not.toMatch(/(^|\s)(md:)?opacity-0/);
    }
  });

  it("trie de A à Z quand on revient à la colonne du nom", async () => {
    await renderCave();
    const firstName = () => within(screen.getAllByRole("row")[1]).getAllByRole("cell")[0]?.textContent ?? "";
    fireEvent.click(screen.getByRole("button", { name: "Valeur déclarée" }));
    expect(firstName()).toContain("château Margaux");
    fireEvent.click(screen.getByRole("button", { name: "Vin" }));
    expect(firstName()).toContain("Alión");
  });

  it("met les « NV » en dernier au tri par millésime", async () => {
    const rows = await renderCave();
    void rows;
    fireEvent.click(screen.getByRole("button", { name: /millésime/i }));
    const after = screen.getAllByRole("row").slice(1).map((row) => row.textContent ?? "");
    expect(after[after.length - 1]).toContain("Champagne Brut");
  });
});
