import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { resetInvalidationBus } from "@/lib/realtime/invalidation";
import type { Bottle, PortfolioAnalytics, ScanResult } from "@/lib/api";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/dashboard",
  useSearchParams: () => new URLSearchParams(),
  useParams: () => ({}),
}));

beforeAll(() => {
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
});

beforeEach(() => resetInvalidationBus());
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  resetInvalidationBus();
});

/** Bouteille ajoutée par scan : valeur déclarée 25 €, scores inconnus (0). */
const scanned: Bottle = {
  id: "b1",
  nom: "Terres de Schistes",
  appellation: "Saint-Joseph",
  region: "Rhone",
  millesime: "2018",
  quantite: 1,
  valeurUnitaire: 25,
  confiance: 0,
  liquidite: 0,
  tendance12m: 0,
  addedAt: "2026-10-19T08:00:00.000Z",
};

const uncoveredAnalytics: PortfolioAnalytics = {
  asOf: "2026-10-19T08:00:00.000Z",
  positions: [],
  coverage: {
    bottlesWithMarketValue: 0,
    bottlesWithoutMarketValue: 1,
    referencesWithMarketValue: 0,
    referencesWithoutMarketValue: 1,
    bottlesToConfirm: 0,
    referencesToConfirm: 0,
  },
  roi: {
    caveValueEur: 25,
    marketValueEur: null,
    comparedCaveValueEur: 0,
    comparedMarketValueEur: 0,
    latentGainEur: null,
    latentGainPct: null,
    topGainers: [],
    topLosers: [],
  },
  volatility: { weightedStdDevPct: null, level: null, explanation: "Données insuffisantes" },
  liquidity: { weightedScore: null, breakdownPct: null, referencesWithoutLiquidity: 1 },
  confidence: { averageScore: 15, level: "faible" },
  diversification: {
    byRegionPct: { Rhone: 100 },
    byColorPct: { "Non renseigné": 100 },
    byDecadePct: { "2010s": 100 },
    score: 0,
    level: "faible",
    weighting: "valeur-declaree",
  },
};

function serve(routes: Record<string, unknown>) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      const path = String(input).split("?")[0];
      if (path.endsWith("/valuations")) return new Response("[]", { status: 200 });
      const route = routes[path];
      if (route === undefined) return new Response(JSON.stringify({ message: "Not found" }), { status: 404 });
      return new Response(JSON.stringify(route), { status: 200, headers: { "content-type": "application/json" } });
    }),
  );
}

describe("tableau de bord — bouteille sans cote de marché", () => {
  it("n'affiche ni valeur de marché ni plus-value inventées et signale les bouteilles sans cote", async () => {
    serve({
      "/backend-api/bottles": { items: [scanned], total: 1, page: 1, pageSize: 100, totalPages: 1 },
      "/backend-api/analytics/portfolio": uncoveredAnalytics,
      "/backend-api/alerts": {
        asOf: "2026-10-19T08:00:00Z",
        summary: { info: 0, opportunite: 0, attention: 0, critique: 0 },
        items: [],
      },
      "/api/auth/session": { user: null },
    });
    const { default: Dashboard } = await import("@/app/(dashboard)/dashboard/page");
    render(<Dashboard />);

    await waitFor(() => expect(screen.getByText("1 bouteille sans cote (données insuffisantes)")).toBeInTheDocument());
    expect(screen.getByText(/Valeur déclarée : 25/)).toBeInTheDocument();
    // Ni plus-value latente ni montant de marché : la carte reste à « — ».
    expect(screen.queryByText(/plus-value latente/)).toBeNull();
    expect(screen.queryByText(/45\s?€/)).toBeNull();
    expect(screen.queryByText(/\+80/)).toBeNull();
    // Pas de cote, donc pas de mention de son sens (#204).
    expect(screen.queryByText(/Prix payé par l'acheteur/)).toBeNull();
    // Liquidité inconnue (aucune vente) : « — » et explication, pas un score par défaut ni une saisie (#258).
    expect(screen.getByText("Inconnue : moins de 3 ventes connues sur 36 mois")).toBeInTheDocument();
    // Confiance basée données, faible et explicite.
    expect(screen.getByText("15/100")).toBeInTheDocument();
    expect(screen.getByText("Aucune vente comparable : confiance faible")).toBeInTheDocument();
  });

  it("additionne uniquement les bouteilles cotées et nuance la plus-value", async () => {
    const covered: Bottle = { ...scanned, id: "b2", nom: "Petrus", millesime: "2010", valeurUnitaire: 3000 };
    serve({
      "/backend-api/bottles": { items: [scanned, covered], total: 2, page: 1, pageSize: 100, totalPages: 1 },
      "/backend-api/analytics/portfolio": {
        ...uncoveredAnalytics,
        coverage: {
          bottlesWithMarketValue: 1,
          bottlesWithoutMarketValue: 1,
          referencesWithMarketValue: 1,
          referencesWithoutMarketValue: 1,
          bottlesToConfirm: 0,
          referencesToConfirm: 0,
        },
        roi: {
          ...uncoveredAnalytics.roi,
          caveValueEur: 3025,
          marketValueEur: 3450,
          comparedCaveValueEur: 3000,
          comparedMarketValueEur: 3450,
          latentGainEur: 450,
          latentGainPct: 15,
        },
      },
      "/backend-api/alerts": {
        asOf: "2026-10-19T08:00:00Z",
        summary: { info: 0, opportunite: 0, attention: 0, critique: 0 },
        items: [],
      },
      "/api/auth/session": { user: null },
    });
    const { default: Dashboard } = await import("@/app/(dashboard)/dashboard/page");
    render(<Dashboard />);

    await waitFor(() => expect(screen.getByText(/3\s?450\s?€/)).toBeInTheDocument());
    expect(screen.getByText("Prix payé par l'acheteur, frais inclus ; pas le montant perçu par un vendeur.")).toBeInTheDocument();
    expect(screen.getByText("plus-value latente (bouteilles cotées)")).toBeInTheDocument();
    expect(screen.getByText("1 bouteille sans cote (données insuffisantes)")).toBeInTheDocument();
  });

  it("compte à part les bouteilles dont le rapprochement est à confirmer (#254)", async () => {
    const pending: Bottle = { ...scanned, id: "b3", nom: "Chambertin Armand Rousseau", millesime: "2010", quantite: 2 };
    serve({
      "/backend-api/bottles": { items: [pending], total: 1, page: 1, pageSize: 100, totalPages: 1 },
      "/backend-api/analytics/portfolio": {
        ...uncoveredAnalytics,
        coverage: {
          bottlesWithMarketValue: 0,
          bottlesWithoutMarketValue: 0,
          referencesWithMarketValue: 0,
          referencesWithoutMarketValue: 0,
          bottlesToConfirm: 2,
          referencesToConfirm: 1,
        },
      },
      "/backend-api/alerts": {
        asOf: "2026-10-19T08:00:00Z",
        summary: { info: 0, opportunite: 0, attention: 0, critique: 0 },
        items: [],
      },
      "/api/auth/session": { user: null },
    });
    const { default: Dashboard } = await import("@/app/(dashboard)/dashboard/page");
    render(<Dashboard />);

    await waitFor(() => expect(screen.getByText("2 bouteilles à confirmer (hors valeur de marché)")).toBeInTheDocument());
    expect(screen.queryByText(/12\s?500\s?€/)).toBeNull();
  });
});

describe("ScanBottleDialog — valeur déclarée et cote de marché", () => {
  const scanResult: ScanResult = {
    scanData: {
      rawText: "TERRES DE SCHISTES SAINT-JOSEPH 2018",
      confidence: 70,
      detectedDomain: "Terres de Schistes",
      detectedVintage: 2018,
      detectedAppellation: "Saint-Joseph",
      detectedRegion: "Rhone",
      detectedQuality: "Inconnu",
      scannedAt: "2026-10-19T08:00:00.000Z",
      identifiedBy: "etiquette",
    },
    valuation: {
      basis: "donnees-insuffisantes",
      currency: "EUR",
      estimatedLow: null,
      estimatedMid: null,
      estimatedHigh: null,
      comparablesCount: 0,
      sources: [],
      asOf: "2026-10-19T08:00:00.000Z",
      insufficientReason: "Données insuffisantes",
    },
  };

  async function openWithScan() {
    const api = await import("@/lib/api");
    vi.spyOn(api, "scanLabel").mockResolvedValue(scanResult);
    const createBottle = vi.spyOn(api, "createBottle").mockImplementation(async (input) => ({
      ...scanned,
      ...input,
    }));
    const { ScanBottleDialog } = await import("@/components/dashboard/ScanBottleDialog");
    const onBottleAdded = vi.fn();
    const { container } = render(<ScanBottleDialog onClose={vi.fn()} onBottleAdded={onBottleAdded} />);
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(input, {
      target: { files: [new File([new Uint8Array([0xff, 0xd8, 0xff])], "etiquette.jpg", { type: "image/jpeg" })] },
    });
    await waitFor(() => expect(screen.getByLabelText(/Prix d'achat \/ valeur déclarée/)).toBeInTheDocument());
    return { createBottle, onBottleAdded };
  }

  it("affiche « données insuffisantes » au lieu d'une estimation chiffrée", async () => {
    await openWithScan();
    expect(screen.getByText(/Cote de marché : données insuffisantes/)).toHaveTextContent("(aucune vente comparable)");
    expect(screen.queryByText(/Confiance valorisation/)).toBeNull();
    expect(screen.queryByText(/Liquidite :/)).toBeNull();
    expect(screen.queryByText(/\d\s?€/)).toBeNull();
  });

  it("enregistre la valeur déclarée saisie, et des scores inconnus (0)", async () => {
    const { createBottle, onBottleAdded } = await openWithScan();
    fireEvent.change(screen.getByLabelText(/Prix d'achat \/ valeur déclarée/), { target: { value: "25,50" } });
    fireEvent.click(screen.getByRole("button", { name: /Ajouter à ma cave/ }));

    await waitFor(() => expect(onBottleAdded).toHaveBeenCalled());
    expect(createBottle).toHaveBeenCalledWith(
      expect.objectContaining({
        nom: "Terres de Schistes",
        millesime: "2018",
        valeurUnitaire: 25.5,
        confiance: 0,
        liquidite: 0,
        tendance12m: 0,
      }),
    );
  });

  it("« 1.250 » est lu 1 250 € (point des milliers), affiché avant l'ajout et enregistré tel quel (#202)", async () => {
    const { createBottle, onBottleAdded } = await openWithScan();
    fireEvent.change(screen.getByLabelText(/Prix d'achat \/ valeur déclarée/), { target: { value: "1.250" } });
    // Le texte à l'écran est normalisé (espaces fines insécables comprises).
    expect(screen.getByText("Valeur retenue : 1 250 €")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Ajouter à ma cave/ }));
    await waitFor(() => expect(onBottleAdded).toHaveBeenCalled());
    expect(createBottle.mock.calls[0][0].valeurUnitaire).toBe(1250);
  });

  it("un montant ambigu est refusé avec une explication, jamais corrigé en silence (#202)", async () => {
    await openWithScan();
    fireEvent.change(screen.getByLabelText(/Prix d'achat \/ valeur déclarée/), { target: { value: "1,250" } });
    expect(screen.getByRole("alert")).toHaveTextContent(/Montant ambigu/);
    expect(screen.getByRole("button", { name: /Ajouter à ma cave/ })).toBeDisabled();
  });

  it("sans saisie, la valeur déclarée vaut 0 (non renseignée) — jamais une cote", async () => {
    const { createBottle } = await openWithScan();
    fireEvent.click(screen.getByRole("button", { name: /Ajouter à ma cave/ }));
    await waitFor(() => expect(createBottle).toHaveBeenCalled());
    expect(createBottle.mock.calls[0][0].valeurUnitaire).toBe(0);
  });

  it("refuse un montant invalide", async () => {
    await openWithScan();
    fireEvent.change(screen.getByLabelText(/Prix d'achat \/ valeur déclarée/), { target: { value: "-3" } });
    expect(screen.getByRole("button", { name: /Ajouter à ma cave/ })).toBeDisabled();
  });
});

describe("valeur déclarée saisie selon la langue (#202)", () => {
  it("lit les montants français et traite le vide comme non renseigné", async () => {
    const { parseAmount } = await import("@/components/dashboard/format");
    expect(parseAmount("", "fr")).toEqual({ ok: true, value: 0, empty: true });
    expect(parseAmount(" 1 250,5 ", "fr")).toEqual({ ok: true, value: 1250.5, empty: false });
    expect(parseAmount("abc", "fr")).toEqual({ ok: false, error: "invalid" });
    expect(parseAmount("-1", "fr")).toEqual({ ok: false, error: "invalid" });
  });
});
