import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import React from "react";
import type { Bottle, BottleInsight } from "@/lib/api";
import { resetInvalidationBus } from "@/lib/realtime/invalidation";

/**
 * #257 : avec 150 références, la page Valorisation ne dépasse plus la limite
 * publique de 100 requêtes / minute : valorisations lues par pages, historiques
 * en une requête. Le serveur simulé applique la limite et répond 429 au-delà.
 */

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/dashboard/valorisation",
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
  vi.resetModules();
});

const LIMIT_PER_MINUTE = 100;

const bottles: Bottle[] = Array.from({ length: 150 }, (_, i) => ({
  id: `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
  nom: `Cuvée ${i}`,
  appellation: "Pomerol",
  region: "Bordeaux",
  millesime: "2010",
  quantite: 1,
  valeurUnitaire: 100,
  confiance: 0,
  liquidite: 0,
  tendance12m: 0,
  addedAt: "2026-11-01T00:00:00.000Z",
}));

function insightOf(bottle: Bottle): BottleInsight {
  return {
    bottle,
    marketMatch: null,
    valuation: {
      basis: "ventes-comparables",
      status: "valide",
      currency: "EUR",
      estimatedLow: 90,
      estimatedMid: 100,
      estimatedHigh: 110,
      sources: ["christies"],
      asOf: "2026-11-23T00:00:00.000Z",
      comparablesUsed: [],
    },
  } as unknown as BottleInsight;
}

function page<T>(items: T[], pageNumber: number, pageSize: number) {
  const total = items.length;
  return {
    items: items.slice((pageNumber - 1) * pageSize, pageNumber * pageSize),
    total,
    page: pageNumber,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  };
}

describe("page Valorisation — cave de 150 références (#257)", () => {
  it("aucun refus 429, toutes les références valorisées, plus de requête par référence", async () => {
    const calls: string[] = [];
    let refused = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = new URL(String(input), "http://localhost");
        calls.push(url.pathname);
        if (calls.length > LIMIT_PER_MINUTE) {
          refused += 1;
          return new Response(JSON.stringify({ message: "Trop de requêtes" }), { status: 429 });
        }
        const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
        const params = url.searchParams;
        switch (url.pathname) {
          case "/backend-api/bottles":
            return json(page(bottles, Number(params.get("page") ?? 1), Number(params.get("pageSize") ?? 20)));
          case "/backend-api/insights/bottles":
            return json(page(bottles.map(insightOf), Number(params.get("page") ?? 1), Number(params.get("pageSize") ?? 50)));
          case "/backend-api/insights/valuations":
            return json(Object.fromEntries((params.get("ids") ?? "").split(",").map((id) => [id, []])));
          default:
            return new Response(JSON.stringify({ message: "Not found" }), { status: 404 });
        }
      }),
    );

    const { default: ValorisationPage } = await import("@/app/(dashboard)/dashboard/valorisation/page");
    render(<ValorisationPage />);

    await waitFor(() => expect(screen.getByText(/150 références valorisées sur 150/)).toBeInTheDocument());
    expect(refused).toBe(0);
    // 15 000 € = 150 références × 100 €.
    expect(screen.getAllByText(/15\s?000\s?€/).length).toBeGreaterThan(0);
    // Aucune requête unitaire par bouteille ; 3 pages de valorisations et 1 requête d'historiques.
    expect(calls.filter((path) => /^\/backend-api\/insights\/bottles\/[^/]+/.test(path))).toEqual([]);
    expect(calls.filter((path) => path === "/backend-api/insights/bottles")).toHaveLength(3);
    expect(calls.filter((path) => path === "/backend-api/insights/valuations")).toHaveLength(1);
    expect(calls.length).toBeLessThan(15);
  });
});

describe("page Valorisation — rapprochements à confirmer et écartés (#254)", () => {
  it("un rapprochement écarté par le membre est sans cote, jamais « à confirmer »", async () => {
    const [valide, aConfirmer, ecarte] = bottles.slice(0, 3);
    const match = { wineId: "vin-x", wineVintageId: "vin-x-2010", wineName: "Vin X", vintage: "2010", method: "trigram", confidence: 0.6 };
    const retenu = (bottle: Bottle, status: "a-confirmer" | "infirme"): BottleInsight =>
      ({
        ...insightOf(bottle),
        marketMatch: { ...match, status },
        valuation: { ...insightOf(bottle).valuation, status: "rapprochement-a-confirmer", estimatedLow: null, estimatedMid: null, estimatedHigh: null },
      }) as unknown as BottleInsight;
    const cave = [valide, aConfirmer, ecarte];
    const insights = [insightOf(valide), retenu(aConfirmer, "a-confirmer"), retenu(ecarte, "infirme")];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = new URL(String(input), "http://localhost");
        const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
        const params = url.searchParams;
        switch (url.pathname) {
          case "/backend-api/bottles":
            return json(page(cave, Number(params.get("page") ?? 1), Number(params.get("pageSize") ?? 20)));
          case "/backend-api/insights/bottles":
            return json(page(insights, Number(params.get("page") ?? 1), Number(params.get("pageSize") ?? 50)));
          case "/backend-api/insights/valuations":
            return json(Object.fromEntries((params.get("ids") ?? "").split(",").map((id) => [id, []])));
          default:
            return new Response(JSON.stringify({ message: "Not found" }), { status: 404 });
        }
      }),
    );

    const { default: ValorisationPage } = await import("@/app/(dashboard)/dashboard/valorisation/page");
    render(<ValorisationPage />);

    await waitFor(() => expect(screen.getByText(/1 référence valorisée sur 3/)).toBeInTheDocument());
    expect(screen.getByText(/^1 référence à confirmer \(rapprochement incertain, à valider sur sa fiche\)/)).toBeInTheDocument();
    expect(screen.getByText(/^1 référence sans cote \(rapprochement écarté sur sa fiche\), exclue du total\./)).toBeInTheDocument();
    expect(screen.queryByText(/données insuffisantes/)).toBeNull();
  });
});
