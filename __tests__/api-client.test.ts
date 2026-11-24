import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ApiError,
  createBottle,
  createListing,
  deleteBottle,
  fetchAuctions,
  fetchMarketOverview,
  fetchMarketWine,
  fetchMarketWines,
  fetchScanQuote,
  fetchMyListings,
  importMarketData,
  scanLabel,
  triggerMarketSync,
  updateListing,
  type CreateListingInput,
} from "@/lib/api";
import { resetInvalidationBus, subscribeDataChanges } from "@/lib/realtime/invalidation";

const fetchMock = vi.fn();

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  resetInvalidationBus();
});

afterEach(() => {
  vi.unstubAllGlobals();
  resetInvalidationBus();
});

const listing: CreateListingInput = {
  cellarBottleId: "b1",
  title: "Château Margaux",
  vintage: "2015",
  region: "Bordeaux",
  wineType: "vin_rouge",
  priceEur: 890,
  quantity: 1,
  status: "active",
};

describe("API marché (contrat market-data)", () => {
  it("appelle les routes publiques via le proxy same-origin", async () => {
    fetchMock.mockImplementation(async () => json({ items: [], total: 0, page: 1, pageSize: 20, totalPages: 0 }));
    await fetchMarketWines({ search: "margaux", eligibleOnly: true, pageSize: 10 });
    await fetchAuctions({ region: "Bordeaux", pageSize: 20 });
    await fetchMarketWine("wv 1");

    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      "/backend-api/market/wines?search=margaux&eligibleOnly=true&pageSize=10",
      "/backend-api/market/auctions?region=Bordeaux&pageSize=20",
      "/backend-api/market/wines/wv%201",
    ]);
  });

  it("transmet le message d'erreur du backend", async () => {
    fetchMock.mockResolvedValue(json({ statusCode: 503, message: "Base de données non configurée" }, 503));
    const error = await fetchMarketOverview().catch((cause) => cause);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 503, message: "Base de données non configurée" });
  });

  it("synchronisation et import (admin) préviennent les vues du marché", async () => {
    const listener = vi.fn();
    subscribeDataChanges("market-sync", listener);
    fetchMock.mockResolvedValueOnce(json([]));
    await triggerMarketSync("idealwine");
    expect(fetchMock).toHaveBeenLastCalledWith(
      "/backend-api/market/sync",
      expect.objectContaining({ method: "POST", body: JSON.stringify({ sourceId: "idealwine" }) }),
    );

    fetchMock.mockResolvedValueOnce(json({ errors: [{ line: 2, reason: "prix < 50 €" }] }));
    const result = await importMarketData({ sourceId: "import-manuel", format: "csv", content: "wine_name\n" });
    expect(result.errors).toEqual([{ line: 2, reason: "prix < 50 €" }]);
    expect(listener).toHaveBeenCalledTimes(2);
  });
});

describe("annonces des membres", () => {
  it("refuse un prix inférieur à 50 € sans appeler le backend", async () => {
    await expect(createListing({ ...listing, priceEur: 49 })).rejects.toThrow("au moins 50 €");
    await expect(updateListing("l1", { priceEur: 10 })).rejects.toBeInstanceOf(ApiError);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("publie une annonce et prévient les autres vues", async () => {
    const listener = vi.fn();
    subscribeDataChanges("listings", listener);
    fetchMock.mockResolvedValue(json({ id: "l1", ...listing }));
    await createListing(listing);
    expect(fetchMock).toHaveBeenCalledWith(
      "/backend-api/listings",
      expect.objectContaining({ method: "POST", body: JSON.stringify(listing) }),
    );
    expect(listener).toHaveBeenCalledOnce();
  });

  it("accepte « mes annonces » en tableau ou paginées", async () => {
    fetchMock.mockResolvedValueOnce(json([{ id: "a" }]));
    expect(await fetchMyListings()).toEqual([{ id: "a" }]);
    fetchMock.mockResolvedValueOnce(json({ items: [{ id: "b" }], total: 1, page: 1, pageSize: 20, totalPages: 1 }));
    expect(await fetchMyListings()).toEqual([{ id: "b" }]);
  });
});

describe("cave : synchronisation après mutation", () => {
  it("prévient les vues de la cave après ajout et suppression", async () => {
    const listener = vi.fn();
    subscribeDataChanges("cellar", listener);
    fetchMock.mockResolvedValueOnce(json({ id: "b1" }));
    await createBottle({
      nom: "Château Margaux",
      appellation: "Margaux",
      region: "Bordeaux",
      millesime: "2015",
      quantite: 1,
      valeurUnitaire: 890,
      confiance: 0,
      liquidite: 0,
      tendance12m: 0,
    });
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));
    await deleteBottle("b1");
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it("ne prévient pas si la mutation échoue", async () => {
    const listener = vi.fn();
    subscribeDataChanges("cellar", listener);
    fetchMock.mockResolvedValueOnce(json({}, 500));
    await expect(deleteBottle("b1")).rejects.toThrow();
    expect(listener).not.toHaveBeenCalled();
  });
});

describe("scanLabel", () => {
  const scanResult = {
    scanData: {
      rawText: "SAINT-JOSEPH", confidence: 62, detectedDomain: "Saint-Joseph", detectedVintage: 2019,
      detectedAppellation: "Saint-Joseph", detectedRegion: "Rhone", detectedQuality: "Inconnu", scannedAt: "2026-10-19T09:15:50.000Z",
    },
    valuation: {
      basis: "donnees-insuffisantes", currency: "EUR", estimatedLow: null, estimatedMid: null, estimatedHigh: null,
      comparablesCount: 0, sources: [], asOf: "2026-10-19T09:15:50.000Z",
      insufficientReason: "Données insuffisantes : aucune vente comparable conclue trouvée (minimum 3). Aucune cote n'est estimée.",
    },
  };
  const image = new File([new Uint8Array([0xff, 0xd8, 0xff])], "etiquette.jpg", { type: "image/jpeg" });

  it("extrait le résultat de l'enveloppe renvoyée par le backend", async () => {
    fetchMock.mockResolvedValueOnce(json({ success: true, message: "Wine bottle scanned successfully", scanResult, timestamp: "2026-10-19T09:15:50.000Z" }, 201));
    await expect(scanLabel(image)).resolves.toEqual(scanResult);
  });

  it("explique en français une photo refusée pour sa taille, même si la plateforme répond en anglais (#255)", async () => {
    fetchMock.mockResolvedValueOnce(new Response("Request Entity Too Large", { status: 413 }));
    const error = (await scanLabel(image).catch((e: unknown) => e)) as Error;
    expect(error.message).toMatch(/^Photo trop lourde pour l'envoi/);
    expect(error.message).not.toMatch(/Payload|Too Large/i);
  });

  it("garde le message en français du serveur, pas celui des validateurs en anglais", async () => {
    fetchMock.mockResolvedValueOnce(json({ statusCode: 400, message: "Photo iPhone (HEIC) illisible : réglez l'appareil photo sur « Le plus compatible »" }, 400));
    await expect(scanLabel(image)).rejects.toThrow(/« Le plus compatible »/);
    fetchMock.mockResolvedValueOnce(json({ statusCode: 400, message: "Validation failed (current file type is application/pdf)" }, 400));
    await expect(scanLabel(image)).rejects.toThrow(/^Photo refusée : envoyez une image JPG, PNG, WebP ou HEIC/);
  });

  it("refuse une réponse sans étiquette exploitable au lieu de faire planter l'interface", async () => {
    fetchMock.mockResolvedValueOnce(json({ success: true }, 201));
    await expect(scanLabel(image)).rejects.toThrow(/Réponse du scan invalide/);
  });
});

describe("fetchScanQuote (#209)", () => {
  it("demande la cote par l'identifiant du vin, le millésime et le format", async () => {
    const valuation = { basis: "ventes-comparables", currency: "EUR", estimatedLow: 380, estimatedMid: 400, estimatedHigh: 420, comparablesCount: 4, sources: ["A"], asOf: "2026-11-12T00:00:00Z", wineId: "vega-sicilia-unico" };
    fetchMock.mockResolvedValueOnce(json(valuation));
    await expect(fetchScanQuote("vega-sicilia-unico", "2010", "magnum")).resolves.toEqual(valuation);
    const url = new URL(String(fetchMock.mock.calls[0][0]), "http://localhost");
    expect(url.pathname).toMatch(/\/ocr\/cote$/);
    expect(Object.fromEntries(url.searchParams)).toEqual({ wineId: "vega-sicilia-unico", millesime: "2010", format: "magnum" });
  });

  it("omet le format absent et remonte une erreur lisible", async () => {
    fetchMock.mockResolvedValueOnce(json({ statusCode: 404, message: "Vin inconnu absent du référentiel" }, 404));
    await expect(fetchScanQuote("inconnu", "NV")).rejects.toBeInstanceOf(ApiError);
    expect(String(fetchMock.mock.calls[0][0])).not.toContain("format=");
  });

  it("l'ajout direct sans validation (scan-and-add) n'existe plus", async () => {
    expect("scanAndAdd" in (await import("@/lib/api"))).toBe(false);
  });
});
