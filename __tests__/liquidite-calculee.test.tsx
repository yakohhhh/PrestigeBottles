import { render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { resetInvalidationBus } from "@/lib/realtime/invalidation";
import type { Bottle, PortfolioAnalytics, PositionAnalytics } from "@/lib/api";

// #258 : la page Liquidité montre la liquidité et la tendance calculées sur
// les ventes, jamais les valeurs saisies (Margaux : saisie 85/100 et +4,2 %,
// calculée 43/100 sans tendance).

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/dashboard/liquidite",
  useSearchParams: () => new URLSearchParams(),
  useParams: () => ({}),
}));

beforeAll(async () => {
  if (!("ResizeObserver" in globalThis)) {
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    );
  }
  await import("@/app/(dashboard)/dashboard/liquidite/page");
  await import("@/app/(dashboard)/dashboard/cave/page");
}, 60_000);

beforeEach(() => resetInvalidationBus());
afterEach(() => {
  vi.unstubAllGlobals();
  resetInvalidationBus();
});

const bottle = (id: string, nom: string, liquidite: number, tendance12m: number): Bottle => ({
  id,
  nom,
  appellation: "Margaux",
  region: "Bordeaux",
  millesime: "2015",
  quantite: 2,
  valeurUnitaire: 600,
  confiance: 0,
  liquidite,
  tendance12m,
  addedAt: "2026-11-01T00:00:00.000Z",
});

const position = (
  bottleId: string,
  nom: string,
  liquidity: PositionAnalytics["liquidity"],
  trendPct: number | null,
): PositionAnalytics => ({
  bottleId,
  nom,
  millesime: "2015",
  region: "Bordeaux",
  quantite: 2,
  caveValueEur: 1200,
  marketValueEur: null,
  latentGainEur: null,
  latentGainPct: null,
  basis: "donnees-insuffisantes",
  confidenceScore: 30,
  matchToConfirm: false,
  liquidity,
  trend12m: {
    pct: trendPct,
    recentSales: 1,
    priorSales: 0,
    explanation: "Tendance non calculée : 1 vente distincte sur les 12 derniers mois, 0 sur les 12 précédents (minimum 2 dans chaque période).",
  },
});

const MARGAUX_LIQUIDITY: PositionAnalytics["liquidity"] = {
  score: 43,
  level: "basse",
  salesCount: 7,
  housesCount: 3,
  averageIntervalDays: 120,
  lastSaleDay: "2026-11-02",
  lookbackDays: 1095,
  explanation: "7 ventes distinctes sur 36 mois, 3 maisons de ventes, une vente tous les 120 jours en moyenne (dernière le 02/11/2026).",
};

const UNKNOWN: PositionAnalytics["liquidity"] = {
  score: null,
  level: null,
  salesCount: 0,
  housesCount: 0,
  averageIntervalDays: null,
  lastSaleDay: null,
  lookbackDays: 1095,
  explanation: "Aucune vente conclue connue sur 36 mois : liquidité inconnue.",
};

function analytics(positions: PositionAnalytics[], weightedScore: number | null): PortfolioAnalytics {
  return {
    asOf: "2026-12-10T00:00:00.000Z",
    positions,
    coverage: {
      bottlesWithMarketValue: 0,
      bottlesWithoutMarketValue: 4,
      referencesWithMarketValue: 0,
      referencesWithoutMarketValue: 2,
      bottlesToConfirm: 0,
      referencesToConfirm: 0,
    },
    roi: {
      caveValueEur: 2400,
      marketValueEur: null,
      comparedCaveValueEur: 0,
      comparedMarketValueEur: 0,
      latentGainEur: null,
      latentGainPct: null,
      topGainers: [],
      topLosers: [],
    },
    volatility: { weightedStdDevPct: null, level: null, explanation: "Données insuffisantes" },
    liquidity: { weightedScore, breakdownPct: null, referencesWithoutLiquidity: positions.filter((p) => p.liquidity.score === null).length },
    confidence: { averageScore: 30, level: "faible" },
    diversification: { byRegionPct: { Bordeaux: 100 }, byColorPct: {}, byDecadePct: {}, score: 0, level: "faible", weighting: "valeur-declaree" },
  };
}

function serve(bottles: Bottle[], portfolio: PortfolioAnalytics) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      const path = String(input).split("?")[0];
      const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
      if (path === "/backend-api/bottles") return json({ items: bottles, total: bottles.length, page: 1, pageSize: 100, totalPages: 1 });
      if (path === "/backend-api/analytics/portfolio") return json(portfolio);
      return new Response(JSON.stringify({ message: "Not found" }), { status: 404 });
    }),
  );
}

describe("page Liquidité (#258)", () => {
  it("affiche la liquidité calculée et expliquée, jamais la saisie ; tendance « — » sans ventes suffisantes", async () => {
    serve(
      [bottle("b1", "Château Margaux", 85, 4.2), bottle("b2", "Vin Sans Ventes", 70, -3)],
      analytics([position("b1", "Château Margaux", MARGAUX_LIQUIDITY, null), position("b2", "Vin Sans Ventes", UNKNOWN, null)], 43),
    );
    const { default: LiquiditePage } = await import("@/app/(dashboard)/dashboard/liquidite/page");
    render(<LiquiditePage />);

    const table = await screen.findByRole("table", { name: /classées par score de liquidité/ });
    const row = within(table).getByRole("link", { name: /Château Margaux 2015/ }).closest("tr")!;
    expect(within(row).getByRole("meter", { name: "Liquidité Château Margaux" }).getAttribute("aria-valuenow")).toBe("43");
    expect(within(row).getByText("1 vente / 120 j")).toBeTruthy();
    expect(within(row).getByText("3 maisons")).toBeTruthy();
    expect(within(row).queryByText(/4,2/)).toBeNull();
    expect(row.querySelector('[title^="7 ventes distinctes sur 36 mois"]')).not.toBeNull();
    // Vin sans vente : exclu du classement, signalé, jamais à sa saisie (70).
    expect(within(table).queryByText(/Vin Sans Ventes/)).toBeNull();
    expect(screen.getByText("1 référence sans liquidité calculée")).toBeTruthy();
    expect(screen.queryByRole("meter", { name: "Liquidité Vin Sans Ventes" })).toBeNull();
    // Score global : celui de l'analyse (43), seuils partagés (basse < 50).
    expect(screen.getAllByText("43").length).toBeGreaterThan(0);
    expect(screen.queryByText("85")).toBeNull();
  });

  it("sans aucune vente connue : score « — » et explication, pas de moyenne des saisies", async () => {
    serve([bottle("b2", "Vin Sans Ventes", 70, -3)], analytics([position("b2", "Vin Sans Ventes", UNKNOWN, null)], null));
    const { default: LiquiditePage } = await import("@/app/(dashboard)/dashboard/liquidite/page");
    render(<LiquiditePage />);

    await waitFor(() => expect(screen.getByText("Aucune bouteille à liquidité connue")).toBeTruthy());
    expect(screen.getByText(/Aucun vin de votre cave n'a au moins 3 ventes conclues connues sur 36 mois : la liquidité/)).toBeTruthy();
    expect(screen.queryByText("70")).toBeNull();
  });
});

describe("page Cave : tendance calculée (#258)", () => {
  it("une tendance calculée de 0 % s'affiche ; seule une tendance inconnue (null) vaut « — »", async () => {
    const stable = position("b1", "Château Margaux", MARGAUX_LIQUIDITY, 0);
    const stableTrend = { ...stable.trend12m, recentSales: 3, priorSales: 2, explanation: "Médiane des ventes des 12 derniers mois vs les 12 précédents (3 ventes distinctes sur les 12 derniers mois, 2 sur les 12 précédents)." };
    serve(
      [bottle("b1", "Château Margaux", 85, 4.2), bottle("b2", "Vin Sans Ventes", 70, -3)],
      analytics([{ ...stable, trend12m: stableTrend }, position("b2", "Vin Sans Ventes", UNKNOWN, null)], 43),
    );
    const { default: CavePage } = await import("@/app/(dashboard)/dashboard/cave/page");
    render(<CavePage />);

    const trendCell = (nom: string) => {
      const row = screen.getByText(nom, { selector: "span" }).closest("tr")!;
      return row.querySelector("td[title^=\"Médiane des ventes\"], td[title^=\"Tendance non calculée\"]")!;
    };
    await waitFor(() => expect(trendCell("Château Margaux").textContent).toMatch(/^0,0\s%$/));
    expect(trendCell("Vin Sans Ventes").textContent).toBe("—");
    // Jamais la tendance saisie (+4,2 %, −3 %).
    expect(screen.queryByText(/4,2/)).toBeNull();
  });
});
