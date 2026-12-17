import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import type { ValuationReport } from "@/lib/api";

// Rapport sans aucune cote : « — » attendu partout, jamais « 0 € » (#266).
const REPORT: ValuationReport = {
  id: "8f2c1a90-0000-4000-8000-000000000266",
  createdAt: "2026-12-01T10:00:00.000Z",
  requestedById: "user-1",
  requestedByEmail: "membre@example.com",
  lines: [
    {
      bottleId: "b1", nom: "Pingus", millesime: "2015", region: "RiberaDelDuero", quantite: 2,
      valeurUnitaireMarche: null, basis: "donnees-insuffisantes", confidenceLevel: "faible", authenticityVerdict: "ok",
    },
  ],
  totalMarketValue: 0,
  expertThreshold: 10000,
  status: "auto",
};

const live = (data: unknown) => ({ data, error: null, loading: false, status: "live", updatedAt: null, refresh: vi.fn(), mutate: vi.fn() });
const reports = live([REPORT]);
const cellar = live([]);
const portfolio = live(null);

vi.mock("@/lib/realtime", () => ({
  useReports: () => reports,
  useCellar: () => cellar,
  usePortfolioAnalytics: () => portfolio,
}));
vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  fetchReport: vi.fn(async () => ({ ...REPORT, signatureValid: null })),
}));

describe("page des rapports (#266)", () => {
  it("affiche « — » et la région en clair pour un rapport sans cote", async () => {
    const { default: ReportsPage } = await import("@/app/(dashboard)/dashboard/reports/page");
    render(<ReportsPage />);

    const history = screen.getByRole("table", { name: /historique des rapports/i });
    const row = within(history).getAllByRole("row")[1];
    expect(row).toHaveTextContent("—");
    expect(row).not.toHaveTextContent(/0\s€/);

    fireEvent.click(within(row).getByRole("button", { name: /voir le rapport/i }));
    const dialog = await screen.findByRole("dialog");
    expect(await within(dialog).findByText(/Ribera del Duero/)).toBeInTheDocument();
    expect(dialog).not.toHaveTextContent("RiberaDelDuero");
    expect(within(dialog).getByText("Valorisation de marché totale").nextElementSibling).toHaveTextContent(/^—$/);
  });
});
