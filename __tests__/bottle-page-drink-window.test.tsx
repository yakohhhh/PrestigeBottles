import { render, screen } from "@testing-library/react";
import { beforeAll, describe, expect, it, vi } from "vitest";

const bottle = {
  id: "b1", nom: "La Rioja Alta Gran Reserva 904", appellation: "Rioja", region: "Rioja", millesime: "2010",
  quantite: 1, valeurUnitaire: 0,
};
const insight = {
  bottle,
  marketMatch: { wineVintageId: "w1", wineName: bottle.nom, vintage: "2010", method: "exact", status: "certain" },
  valuation: {
    status: "donnees-insuffisantes", basis: "donnees-insuffisantes", estimatedLow: null, estimatedMid: null, estimatedHigh: null,
    trend12m: { pct: null, explanation: "" }, liquidity: { score: null, explanation: "" }, comparablesUsed: [], sources: [],
  },
  confidence: { score: 0, level: "faible", reasons: [] },
  authenticity: { verdict: "ok", riskScore: 0, flags: [] },
  recommendation: null,
};
// Le référentiel porte une fenêtre, mais aucune source ne l'accompagne.
const market = {
  wine: { wineVintageId: "w1", wineName: bottle.nom, producerName: "Producteur du référentiel", drinkFrom: 2013, drinkTo: 2025, basis: "donnees-insuffisantes", comparablesCount: 0 },
  valuationHistory: [], sales: [], offers: [], listings: [],
};

const live = (data: unknown) => ({ data, error: null, loading: false, status: "live", updatedAt: 1, refresh: vi.fn(), mutate: vi.fn() });
vi.mock("next/navigation", () => ({ useParams: () => ({ id: "b1" }) }));
vi.mock("@/lib/realtime", () => ({
  useBottle: () => live(bottle),
  useBottleInsight: () => live(insight),
  useValuationHistory: () => live([]),
  useMarketWine: () => live(market),
  useLiveQuery: () => live(null),
}));

// Import à froid de la page (recharts) hors du délai du test.
beforeAll(async () => {
  await import("@/app/(dashboard)/dashboard/bottle/[id]/page");
}, 60_000);

describe("fiche bouteille : fenêtre de dégustation (#79)", () => {
  it("n'affiche pas la fenêtre du référentiel, qui ne cite aucune source", async () => {
    const { default: BottlePage } = await import("@/app/(dashboard)/dashboard/bottle/[id]/page");
    const { container } = render(<BottlePage />);
    // La fiche du référentiel est bien chargée : son producteur s'affiche.
    expect(screen.getByText(/Producteur du référentiel/)).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/2013|2025|À boire/);
  });
});
