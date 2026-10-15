// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  PRODUCTS,
  getAllProducts,
  getProductBySlug,
  getProductCategory,
  getSimilarProducts,
  slugify,
} from "@/lib/catalog/products";

describe("slugify", () => {
  it("retire les accents et normalise la casse", () => {
    expect(slugify("Château Pétrus")).toBe("chateau-petrus");
    expect(slugify("Romanée-Conti")).toBe("romanee-conti");
    expect(slugify("Côte-Rôtie La Turque")).toBe("cote-rotie-la-turque");
  });

  it("réduit les séparateurs et n'en laisse pas aux extrémités", () => {
    expect(slugify("  Krug   Grande   Cuvée  ")).toBe("krug-grande-cuvee");
    expect(slugify("Château d'Yquem")).toBe("chateau-d-yquem");
  });
});

describe("catalogue", () => {
  it("expose des slugs uniques — ce sont des URLs", () => {
    const slugs = PRODUCTS.map((product) => product.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
  });

  it("n'expose aucun slug vide ou non normalisé", () => {
    for (const product of PRODUCTS) {
      expect(product.slug).not.toBe("");
      expect(product.slug).toBe(slugify(product.slug));
    }
  });

  it("donne au moins un visuel et des caractéristiques complètes à chaque produit", () => {
    for (const product of PRODUCTS) {
      expect(product.images.length).toBeGreaterThan(0);
      for (const image of product.images) {
        expect(image.alt).toContain(product.nom);
      }
      expect(Object.values(product.caracteristiques).every(Boolean)).toBe(true);
    }
  });

  it("retrouve un produit par son slug et renvoie undefined sinon", () => {
    expect(getProductBySlug("chateau-petrus-2018")?.nom).toBe("Château Pétrus");
    expect(getProductBySlug("bouteille-inexistante")).toBeUndefined();
  });

  it("déduit une fenêtre de dégustation, sauf pour un champagne non millésimé", () => {
    expect(getProductBySlug("chateau-petrus-2018")?.caracteristiques.apogee).toBe("2026 – 2043");
    expect(getProductBySlug("krug-grande-cuvee-nv")?.caracteristiques.apogee).toBe("Prêt à boire");
  });

  it("laisse une annonce surcharger ses caractéristiques", () => {
    // Le cépage de Sassicaia ne suit pas la règle régionale « Autre ».
    expect(getProductBySlug("sassicaia-2019")?.caracteristiques.cepage).toBe(
      "Cabernet Sauvignon, Cabernet Franc",
    );
    // Les champs non surchargés gardent leur valeur déduite.
    expect(getProductBySlug("sassicaia-2019")?.caracteristiques.contenance).toBe("75 cl");
  });

  it("dérive la catégorie du fil d'ariane depuis la région", () => {
    const product = getProductBySlug("hermitage-la-chapelle-2017")!;
    expect(getProductCategory(product)).toEqual({ label: "Rhone", slug: "rhone" });
  });
});

describe("getSimilarProducts", () => {
  it("n'inclut jamais le produit courant", () => {
    for (const product of getAllProducts()) {
      const slugs = getSimilarProducts(product.slug).map((similaire) => similaire.slug);
      expect(slugs).not.toContain(product.slug);
    }
  });

  it("respecte la limite demandée", () => {
    expect(getSimilarProducts("chateau-petrus-2018").length).toBe(4);
    expect(getSimilarProducts("chateau-petrus-2018", 2).length).toBe(2);
  });

  it("place la même région avant la même couleur", () => {
    const reference = getProductBySlug("chateau-petrus-2018")!;
    const similaires = getSimilarProducts(reference.slug);
    expect(similaires.every((similaire) => similaire.region === reference.region)).toBe(true);
  });

  it("complète par la couleur quand la région ne suffit pas", () => {
    // Le Rhône ne compte que deux bouteilles : la seconde moitié vient d'ailleurs.
    const similaires = getSimilarProducts("hermitage-la-chapelle-2017");
    expect(similaires.length).toBe(4);
    expect(similaires.filter((s) => s.region === "Rhone").length).toBe(1);
    expect(similaires.every((s) => s.couleur === "Rouge")).toBe(true);
  });

  it("classe chaque rang par écart de prix croissant", () => {
    const reference = getProductBySlug("chateau-petrus-2018")!;
    const ecarts = getSimilarProducts(reference.slug)
      .filter((s) => s.region === reference.region)
      .map((s) => Math.abs(s.prix - reference.prix));
    expect(ecarts).toEqual([...ecarts].sort((a, b) => a - b));
  });

  it("renvoie moins de suggestions que demandé plutôt que d'en inventer", () => {
    // Trois champagnes au catalogue : Krug ne peut en proposer que deux.
    expect(getSimilarProducts("krug-grande-cuvee-nv").length).toBe(2);
  });

  it("renvoie une liste vide pour un slug inconnu", () => {
    expect(getSimilarProducts("bouteille-inexistante")).toEqual([]);
  });
});
