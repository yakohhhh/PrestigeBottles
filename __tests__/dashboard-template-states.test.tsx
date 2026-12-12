import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { resetInvalidationBus } from "@/lib/realtime/invalidation";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/dashboard",
  useSearchParams: () => new URLSearchParams(),
  useParams: () => ({}),
}));

// Import à froid des pages (recharts, client API) hors du délai de chaque test :
// ~0,5 s seul, plus de 5 s quand toute la suite tourne en parallèle.
beforeAll(async () => {
  await import("@/app/(dashboard)/dashboard/page");
  await import("@/app/(dashboard)/dashboard/marche/page");
}, 60_000);

// Recharts mesure son conteneur : jsdom n'a pas de ResizeObserver.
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

type Routes = Record<string, unknown | ((url: string) => Response)>;

function serve(routes: Routes) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      const path = url.split("?")[0];
      const route = routes[path];
      if (route === undefined) return new Response(JSON.stringify({ message: "Not found" }), { status: 404 });
      if (typeof route === "function") return route(url);
      return new Response(JSON.stringify(route), { status: 200, headers: { "content-type": "application/json" } });
    }),
  );
}

const emptyPage = { items: [], total: 0, page: 1, pageSize: 100, totalPages: 0 };

beforeEach(() => resetInvalidationBus());
afterEach(() => {
  vi.unstubAllGlobals();
  resetInvalidationBus();
});

describe("tableau de bord — cave vide", () => {
  it("garde la mise en page avec « — » et propose d'ajouter une bouteille", async () => {
    serve({
      "/backend-api/bottles": emptyPage,
      "/backend-api/alerts": { asOf: "2026-10-18T00:00:00Z", summary: { info: 0, opportunite: 0, attention: 0, critique: 0 }, items: [] },
      "/api/auth/session": { user: null },
    });
    const { default: Dashboard } = await import("@/app/(dashboard)/dashboard/page");
    render(<Dashboard />);

    await waitFor(() => expect(screen.getAllByRole("link", { name: /Ajouter une bouteille/i }).length).toBeGreaterThan(0));
    expect(screen.getAllByText("—").length).toBeGreaterThan(0);
    // Aucune donnée d'exemple.
    expect(screen.queryByText(/48 750|Jean Dupont|Chateau Margaux/)).toBeNull();
  });
});

describe("données de marché — base non configurée", () => {
  it("affiche le gabarit et invite à configurer Supabase", async () => {
    serve({
      "/backend-api/market/overview": {
        databaseConfigured: false,
        asOf: "2026-10-18T00:00:00Z",
        totals: { wines: 0, vintages: 0, eligibleVintages: 0, observations: 0, auctionResults12m: 0, sourcesConfigured: 0, sourcesTotal: 0 },
        indices: [],
        topMovers: { up: [], down: [] },
        latestAuctions: [],
        sources: [],
      },
      "/backend-api/market/auctions": { ...emptyPage, pageSize: 20 },
      "/backend-api/market/wines": { ...emptyPage, pageSize: 10 },
    });
    const { default: MarchePage } = await import("@/app/(dashboard)/dashboard/marche/page");
    render(<MarchePage />);

    await waitFor(() => expect(screen.getAllByText(/Configurez Supabase/).length).toBeGreaterThan(0));
    expect(screen.queryByText(/Christie|Sotheby|Petrus 2005/)).toBeNull();
  });

  it("annonce l'attente de la première synchronisation", async () => {
    serve({
      "/backend-api/market/overview": {
        databaseConfigured: true,
        asOf: "2026-10-18T00:00:00Z",
        totals: { wines: 10, vintages: 12, eligibleVintages: 0, observations: 0, auctionResults12m: 0, sourcesConfigured: 1, sourcesTotal: 4 },
        indices: [],
        topMovers: { up: [], down: [] },
        latestAuctions: [],
        sources: [],
      },
      "/backend-api/market/auctions": { ...emptyPage, pageSize: 20 },
      "/backend-api/market/wines": { ...emptyPage, pageSize: 10 },
    });
    const { default: MarchePage } = await import("@/app/(dashboard)/dashboard/marche/page");
    render(<MarchePage />);

    await waitFor(() =>
      expect(screen.getAllByText(/En attente de la première synchronisation des sources/).length).toBeGreaterThan(0),
    );
  });

  it("affiche « indice indisponible » au lieu d'un indice à 100 pts quand les vins cotés manquent (#252)", async () => {
    serve({
      "/backend-api/market/overview": {
        databaseConfigured: true,
        asOf: "2026-11-24T00:00:00Z",
        totals: { wines: 378, vintages: 378, eligibleVintages: 1, observations: 167, auctionResults12m: 0, sourcesConfigured: 1, sourcesTotal: 4 },
        indices: [],
        unavailableIndices: [
          { code: "PB-ALL", label: "Indice Prestige Bottles — tout le périmètre", constituents: 1, required: 3 },
          { code: "PB-RIOJA", label: "Rioja", constituents: 2, required: 3 },
        ],
        topMovers: { up: [], down: [] },
        latestAuctions: [],
        latestPrices: [],
        sources: [],
      },
      "/backend-api/market/auctions": { ...emptyPage, pageSize: 20 },
      "/backend-api/market/wines": { ...emptyPage, pageSize: 10 },
    });
    const { default: MarchePage } = await import("@/app/(dashboard)/dashboard/marche/page");
    render(<MarchePage />);

    await waitFor(() => expect(screen.getByText("Indice indisponible : 1 vin coté, 3 requis")).toBeTruthy());
    expect(screen.getByText("Indice indisponible : 2 vins cotés, 3 requis")).toBeTruthy();
    expect(screen.queryByText("100")).toBeNull();
  });
});
