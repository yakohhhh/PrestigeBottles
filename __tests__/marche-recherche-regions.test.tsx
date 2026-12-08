import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { resetInvalidationBus } from "@/lib/realtime/invalidation";

// Page Marché (#260) : pagination des cotes, onglets « pays, puis région » avec
// compteurs, plus de carte Premium décorative.

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/dashboard/marche",
  useSearchParams: () => new URLSearchParams(),
  useParams: () => ({}),
}));

// Import à froid de la page (recharts, client API) : hors du délai de chaque test.
beforeAll(async () => {
  await import("@/app/(dashboard)/dashboard/marche/page");
}, 60_000);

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

const OVERVIEW = {
  databaseConfigured: true,
  storage: "supabase",
  asOf: "2026-12-07T00:00:00Z",
  totals: { wines: 152, vintages: 152, eligibleVintages: 152, observations: 300, auctionResults12m: 32, sourcesConfigured: 1, sourcesTotal: 4 },
  indices: [],
  unavailableIndices: [],
  topMovers: { up: [], down: [] },
  latestAuctions: [],
  latestPrices: [],
  sources: [],
};

const REGION_COUNTS = { Bordeaux: 5, Rhone: 20, Rioja: 7 };

function marketWine(index: number) {
  return {
    wineVintageId: `v${index}`,
    wineId: `w${index}`,
    wineSlug: `vin-${index}`,
    wineName: `Vin ${index}`,
    vintage: "2015",
    wineType: "vin_rouge",
    region: "Bordeaux",
    country: "FR",
    producerName: "Domaine",
    basis: "donnees-insuffisantes",
    estimateLow: null,
    estimateMid: null,
    estimateHigh: null,
    comparablesCount: 0,
    isEligible: true,
  };
}

const IMPERIALE = {
  id: "a1",
  observedAt: "2026-11-21T00:00:00Z",
  sourceId: "faits-publics",
  venue: "Bonhams Hong Kong",
  saleName: null,
  lotNumber: "2012",
  kind: "enchere_frais_inclus",
  wineName: "Château Lafite Rothschild",
  vintage: "2003",
  region: "Bordeaux",
  price: 50000,
  currency: "HKD",
  priceEur: 5500,
  priceEur75cl: 687.5,
  includesBuyerPremium: true,
  format: "imperiale",
  lotQuantity: 1,
  url: null,
};

let requests: string[] = [];

function serve() {
  requests = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input), "http://localhost");
      requests.push(`${url.pathname}${url.search}`);
      const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
      if (url.pathname === "/backend-api/market/overview") return json(OVERVIEW);
      if (url.pathname === "/backend-api/market/auctions") {
        return json({ items: [IMPERIALE], total: 1, page: 1, pageSize: 20, totalPages: 1, regionCounts: REGION_COUNTS });
      }
      if (url.pathname === "/backend-api/market/wines") {
        const page = Number(url.searchParams.get("page") ?? 1);
        const pageSize = Number(url.searchParams.get("pageSize") ?? 20);
        const items = Array.from({ length: pageSize }, (_, i) => marketWine((page - 1) * pageSize + i + 1));
        return json({ items, total: 152, page, pageSize, totalPages: Math.ceil(152 / pageSize) });
      }
      return new Response(JSON.stringify({ message: "Not found" }), { status: 404 });
    }),
  );
}

beforeEach(() => {
  resetInvalidationBus();
  serve();
});
afterEach(() => {
  vi.unstubAllGlobals();
  resetInvalidationBus();
});

async function renderPage() {
  const { default: MarchePage } = await import("@/app/(dashboard)/dashboard/marche/page");
  render(<MarchePage />);
}

describe("page Marché (#260)", () => {
  it("pagine les cotes : 152 références accessibles page par page", async () => {
    await renderPage();
    const nav = await screen.findByRole("navigation", { name: "Pagination des cotes" });
    expect(within(nav).getByText(/1–20 sur 152/)).toBeTruthy();
    expect(screen.getByText("Vin 1")).toBeTruthy();

    fireEvent.click(within(nav).getByRole("button", { name: "Suivant" }));
    await waitFor(() => expect(screen.getByText("Vin 21")).toBeTruthy());
    expect(requests).toContain("/backend-api/market/wines?page=2&pageSize=20");
    expect(within(screen.getByRole("navigation", { name: "Pagination des cotes" })).getByText(/21–40 sur 152/)).toBeTruthy();
  });

  it("onglets pays puis région, tirés de la taxonomie, avec compteurs ; filtre envoyé au serveur", async () => {
    await renderPage();
    const countries = await screen.findByRole("group", { name: "Filtrer les enchères par pays" });
    await waitFor(() => expect(within(countries).getByRole("button", { name: "Toutes (32 ventes)" })).toBeTruthy());
    expect(within(countries).getByRole("button", { name: "France (25 ventes)" })).toBeTruthy();
    expect(within(countries).getByRole("button", { name: "Espagne (7 ventes)" })).toBeTruthy();
    // Sans région « Autre » dans les données, pas d'onglet vide.
    expect(within(countries).queryByRole("button", { name: /Autres régions/ })).toBeNull();

    fireEvent.click(within(countries).getByRole("button", { name: /^Espagne/ }));
    const regions = await screen.findByRole("group", { name: "Filtrer les enchères par région" });
    for (const name of ["Rioja (7 ventes)", "Ribera del Duero (0 vente)", "Priorat (0 vente)", "Jerez (0 vente)"]) {
      expect(within(regions).getByRole("button", { name })).toBeTruthy();
    }
    await waitFor(() => expect(requests).toContain("/backend-api/market/auctions?page=1&pageSize=20&country=ES"));

    fireEvent.click(within(regions).getByRole("button", { name: /^Rioja/ }));
    await waitFor(() => expect(requests).toContain("/backend-api/market/auctions?page=1&pageSize=20&region=Rioja"));
    expect(within(regions).getByRole("button", { name: /^Rioja/ }).getAttribute("aria-pressed")).toBe("true");

    fireEvent.click(within(countries).getByRole("button", { name: /^France/ }));
    const france = await screen.findByRole("group", { name: "Filtrer les enchères par région" });
    expect(within(france).getByRole("button", { name: "Vallée du Rhône (20 ventes)" })).toBeTruthy();
  });

  it("affiche le format en français accentué (« Impériale », pas le code « imperiale »)", async () => {
    await renderPage();
    await waitFor(() => expect(screen.getByText("Impériale (6 L)")).toBeTruthy());
    expect(screen.queryByText(/^imperiale$/)).toBeNull();
  });

  it("n'affiche plus la carte Premium « à partir de 29 € »", async () => {
    await renderPage();
    await screen.findByRole("navigation", { name: "Pagination des cotes" });
    expect(screen.queryByText(/Passer au plan Premium/)).toBeNull();
    expect(screen.queryByText(/Accès Premium/)).toBeNull();
  });
});
