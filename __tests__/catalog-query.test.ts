// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  CATALOG_PAGE_SIZE,
  getCatalogFacets,
  parseCatalogParams,
  toApiParams,
  toCatalogResult,
} from "@/lib/catalog/query";
import { apiProduct } from "./helpers/catalog";

describe("parseCatalogParams", () => {
  it("applique les valeurs par défaut", () => {
    expect(parseCatalogParams({})).toEqual({
      q: "",
      type: undefined,
      region: undefined,
      prixMin: undefined,
      prixMax: undefined,
      sort: "recent",
      page: 1,
    });
  });

  it("valide type, région, prix, tri et page", () => {
    expect(
      parseCatalogParams({
        q: "  Pétrus ",
        type: "vins-rouges",
        region: "rhone",
        prixMin: "100",
        prixMax: "abc",
        sort: "prix-desc",
        page: "3",
      }),
    ).toEqual({
      q: "Pétrus",
      type: "vins-rouges",
      region: "Rhone",
      prixMin: 100,
      prixMax: undefined,
      sort: "prix-desc",
      page: 3,
    });
  });

  it("ignore les valeurs inconnues, dont les spiritueux", () => {
    const params = parseCatalogParams({ type: "spiritueux", region: "ecosse", sort: "populaire", page: "-2" });
    expect(params.type).toBeUndefined();
    expect(params.region).toBeUndefined();
    expect(params.sort).toBe("recent");
    expect(params.page).toBe(1);
  });

  it("borne la recherche à 100 caractères et ne garde que la première valeur", () => {
    expect(parseCatalogParams({ q: "x".repeat(150) }).q).toHaveLength(100);
    expect(parseCatalogParams({ type: ["champagnes", "vins-blancs"] }).type).toBe("champagnes");
  });
});

describe("toApiParams", () => {
  it("traduit l'état d'URL en requête GET /products", () => {
    expect(toApiParams(parseCatalogParams({ q: "krug", type: "champagnes", region: "champagne", prixMin: "100", sort: "prix-asc", page: "2" }))).toEqual({
      page: 2,
      pageSize: CATALOG_PAGE_SIZE,
      search: "krug",
      category: "champagnes",
      region: "Champagne",
      priceMin: 100,
      priceMax: undefined,
      sortBy: "price",
      sortOrder: "asc",
    });
    expect(toApiParams(parseCatalogParams({}))).toMatchObject({ search: undefined, sortBy: "createdAt", sortOrder: "desc" });
  });
});

describe("toCatalogResult", () => {
  it("convertit la page et écarte ce qui sort du périmètre", () => {
    const result = toCatalogResult({
      items: [apiProduct(), apiProduct({ slug: "cognac", category: "spiritueux" }), apiProduct({ slug: "petit", price: 20 })],
      total: 3,
      page: 1,
      totalPages: 1,
    });
    expect(result.items.map((item) => item.slug)).toEqual(["chateau-petrus-2018"]);
    expect(result.total).toBe(1);
  });

  it("garde au moins une page", () => {
    expect(toCatalogResult({ items: [], total: 0, page: 1, totalPages: 0 }).totalPages).toBe(1);
  });
});

describe("getCatalogFacets", () => {
  it("ne propose que des vins et des champagnes", () => {
    const facets = getCatalogFacets();
    expect(facets.types.map((type) => type.value)).toEqual(["vins-rouges", "vins-blancs", "vins-liquoreux", "champagnes"]);
    expect(facets.types.some((type) => /spiritu|cognac|whisk/i.test(type.label))).toBe(false);
    expect(facets.regions.find((region) => region.value === "rhone")?.label).toBe("Vallée du Rhône");
  });
});
