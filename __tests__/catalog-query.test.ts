// @vitest-environment node
import { describe, expect, it } from "vitest";
import { PRODUCTS } from "@/lib/catalog/products";
import {
  CATALOG_PAGE_SIZE,
  getCatalogFacets,
  parseCatalogParams,
  queryProducts,
} from "@/lib/catalog/query";

/** Tout le catalogue filtré, sans pagination. */
async function queryAll(searchParams: Record<string, string | string[]>) {
  const first = await queryProducts(parseCatalogParams(searchParams));
  const items = [...first.items];
  for (let page = 2; page <= first.totalPages; page++) {
    const next = await queryProducts(parseCatalogParams({ ...searchParams, page: String(page) }));
    items.push(...next.items);
  }
  return { ...first, items };
}

describe("parseCatalogParams", () => {
  it("applique les valeurs par défaut", () => {
    expect(parseCatalogParams({})).toEqual({
      q: "",
      couleurs: [],
      regions: [],
      prixMin: undefined,
      prixMax: undefined,
      sort: "recent",
      page: 1,
    });
  });

  it("ignore les valeurs invalides venues de l'URL", () => {
    const params = parseCatalogParams({
      sort: "drop table",
      page: "-3",
      prixMin: "abc",
      prixMax: "",
    });
    expect(params.sort).toBe("recent");
    expect(params.page).toBe(1);
    expect(params.prixMin).toBeUndefined();
    expect(params.prixMax).toBeUndefined();
  });

  it("accepte plusieurs régions et normalise leur casse", () => {
    expect(parseCatalogParams({ region: ["Bordeaux", "champagne"] }).regions).toEqual([
      "bordeaux",
      "champagne",
    ]);
  });
});

describe("queryProducts", () => {
  it("filtre par région, catégorie et prix combinés", async () => {
    const { items } = await queryAll({
      region: ["bordeaux", "bourgogne"],
      couleur: "rouge",
      prixMin: "400",
      prixMax: "1500",
    });
    expect(items.length).toBeGreaterThan(0);
    for (const product of items) {
      expect(["Bordeaux", "Bourgogne"]).toContain(product.region);
      expect(product.couleur).toBe("Rouge");
      expect(product.prix).toBeGreaterThanOrEqual(400);
      expect(product.prix).toBeLessThanOrEqual(1500);
    }
  });

  it("recherche dans le nom sans tenir compte des accents", async () => {
    const target = PRODUCTS.find((product) => /[éèô]/.test(product.nom)) ?? PRODUCTS[0];
    const ascii = target.nom.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase();
    const { items } = await queryAll({ q: ascii });
    expect(items.map((product) => product.slug)).toContain(target.slug);
  });

  it("trie par prix croissant et décroissant", async () => {
    const asc = (await queryAll({ sort: "prix-asc" })).items.map((product) => product.prix);
    const desc = (await queryAll({ sort: "prix-desc" })).items.map((product) => product.prix);
    expect(asc).toEqual([...asc].sort((a, b) => a - b));
    expect(desc).toEqual([...asc].reverse());
  });

  it("trie les nouveautés de la plus récente à la plus ancienne", async () => {
    const { items } = await queryAll({ sort: "recent" });
    const days = items.map((product) => {
      const [, amount, unit] = /(\d+)\s*(j|sem)/.exec(product.dateAjout) ?? [];
      return Number(amount) * (unit === "sem" ? 7 : 1);
    });
    expect(days).toEqual([...days].sort((a, b) => a - b));
  });

  it("pagine et ramène une page hors limites sur la dernière", async () => {
    const first = await queryProducts(parseCatalogParams({}));
    expect(first.items).toHaveLength(Math.min(CATALOG_PAGE_SIZE, PRODUCTS.length));
    expect(first.total).toBe(PRODUCTS.length);

    const beyond = await queryProducts(parseCatalogParams({ page: "999" }));
    expect(beyond.page).toBe(beyond.totalPages);
    expect(beyond.items.length).toBeGreaterThan(0);
  });

  it("renvoie une liste vide quand rien ne correspond", async () => {
    const result = await queryProducts(parseCatalogParams({ q: "introuvable-xyz" }));
    expect(result).toMatchObject({ items: [], total: 0, page: 1, totalPages: 1 });
  });
});

describe("getCatalogFacets", () => {
  it("compte chaque produit une fois par facette", () => {
    const { couleurs, regions } = getCatalogFacets();
    const sum = (facets: { count: number }[]) => facets.reduce((total, f) => total + f.count, 0);
    expect(sum(couleurs)).toBe(PRODUCTS.length);
    expect(sum(regions)).toBe(PRODUCTS.length);
  });
});
