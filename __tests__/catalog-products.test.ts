// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  canOptimizeImage,
  getProductCategory,
  isEligibleProduct,
  regionLabel,
  slugify,
  toCatalogProduct,
  typeLabel,
} from "@/lib/catalog/products";
import { apiProduct } from "./helpers/catalog";

describe("slugify", () => {
  it("retire accents et ponctuation", () => {
    expect(slugify("Château Pétrus")).toBe("chateau-petrus");
    expect(slugify("  Côte-Rôtie « La Turque »  ")).toBe("cote-rotie-la-turque");
  });
});

describe("toCatalogProduct", () => {
  it("convertit une référence de l'API en modèle d'affichage", () => {
    const product = toCatalogProduct(apiProduct());
    expect(product).toMatchObject({
      slug: "chateau-petrus-2018",
      nom: "Château Pétrus",
      producteur: "Château Pétrus",
      millesime: "2018",
      prix: 3200,
      quantite: 2,
      type: "Vins rouges",
      categorie: "vins-rouges",
      region: "Bordeaux",
    });
    expect(product.caracteristiques).toEqual({
      producteur: "Château Pétrus",
      type: "Vins rouges",
      millesime: "2018",
      contenance: "75 cl",
      degre: "14,5 % vol.",
      format: "Bouteille",
    });
  });

  it("décrit chaque visuel et n'invente pas d'image absente", () => {
    const product = toCatalogProduct(apiProduct());
    expect(product.images).toHaveLength(3);
    expect(product.images[0].alt).toBe("Château Pétrus 2018");
    expect(product.images[1].alt).toBe("Château Pétrus 2018 — vue 2");
    expect(toCatalogProduct(apiProduct({ images: [] })).images).toEqual([]);
  });

  it("gère les champagnes non millésimés et les grands formats", () => {
    const krug = toCatalogProduct(
      apiProduct({ category: "champagnes", subcategory: "champagnes-non-millesimes", vintage: "NV", volume: 1500 }),
    );
    expect(krug.type).toBe("Champagnes");
    expect(krug.caracteristiques.millesime).toBe("Non millésimé");
    expect(krug.caracteristiques.contenance).toBe("1,5 l");
    expect(krug.caracteristiques.format).toBe("Magnum");
  });

  it("reprend le prix barré", () => {
    expect(toCatalogProduct(apiProduct({ compareAtPrice: 3500 })).prixBarre).toBe(3500);
  });
});

describe("périmètre du site", () => {
  it("n'accepte que les vins et champagnes d'au moins 50 €", () => {
    expect(isEligibleProduct({ category: "vins", price: 50 })).toBe(true);
    expect(isEligibleProduct({ category: "champagnes", price: 220 })).toBe(true);
    expect(isEligibleProduct({ category: "vins", price: 49.99 })).toBe(false);
    expect(isEligibleProduct({ category: "spiritueux", price: 1150 })).toBe(false);
  });

  it("libelle types et régions", () => {
    expect(typeLabel("vins", "vins-liquoreux")).toBe("Vins liquoreux");
    expect(typeLabel("champagnes", "champagnes-millesimes")).toBe("Champagnes");
    expect(typeLabel("vins")).toBe("Vins");
    expect(regionLabel("Rhone")).toBe("Vallée du Rhône");
    expect(getProductCategory(toCatalogProduct(apiProduct({ region: "Rhone" })))).toEqual({
      label: "Vallée du Rhône",
      slug: "rhone",
    });
  });
});

describe("canOptimizeImage", () => {
  it("n'optimise que les hôtes autorisés par next.config", () => {
    expect(canOptimizeImage("/assets/logo.jpg")).toBe(true);
    expect(canOptimizeImage("https://images.unsplash.com/photo-1")).toBe(true);
    expect(canOptimizeImage("https://abcd.supabase.co/storage/v1/object/public/p.jpg")).toBe(false);
    expect(canOptimizeImage("pas une url")).toBe(false);
  });
});
