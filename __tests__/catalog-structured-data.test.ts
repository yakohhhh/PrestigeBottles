// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { testProduct } from "./helpers/catalog";
import {
  breadcrumbJsonLd,
  productDescription,
  productJsonLd,
  serializeJsonLd,
} from "@/lib/catalog/structured-data";
import { absoluteUrl, getSiteUrl } from "@/lib/site-url";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("getSiteUrl", () => {
  it("préfère NEXT_PUBLIC_SITE_URL et retire la barre finale", () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://prestigebottles.fr/");
    expect(getSiteUrl()).toBe("https://prestigebottles.fr");
  });

  it("retombe sur le domaine de production Vercel", () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "");
    vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", "prestige.vercel.app");
    expect(getSiteUrl()).toBe("https://prestige.vercel.app");
  });

  it("retombe sur localhost en développement", () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "");
    vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", "");
    expect(getSiteUrl()).toBe("http://localhost:3000");
  });

  it("compose des URLs absolues sans doubler la barre", () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://prestigebottles.fr/");
    expect(absoluteUrl("/products/x")).toBe("https://prestigebottles.fr/products/x");
  });
});

describe("productJsonLd", () => {
  it("décrit le produit et son offre", () => {
    const product = testProduct("chateau-petrus-2018");
    const data = productJsonLd(product);

    expect(data["@type"]).toBe("Product");
    expect(data.name).toBe("Château Pétrus 2018");
    expect(data.sku).toBe("chateau-petrus-2018");
    expect(data.image).toHaveLength(product.images.length);
    expect(data.brand.name).toBe("Château Pétrus");
    expect(data.offers).toMatchObject({
      "@type": "Offer",
      priceCurrency: "EUR",
      price: 3200,
      availability: "https://schema.org/InStock",
    });
    expect(data.offers.seller.name).toBe("Prestige Bottles");
  });

  it("n'annonce pas d'image quand la référence n'a pas de photo", () => {
    expect(productJsonLd(testProduct("krug-grande-cuvee-nv"))).not.toHaveProperty("image");
  });

  it("reprend la même description que la balise meta", () => {
    const product = testProduct("chateau-petrus-2018");
    expect(productJsonLd(product).description).toBe(productDescription(product));
  });

  it("signale une rupture de stock", () => {
    const product = { ...testProduct("chateau-latour-2010"), quantite: 0 };
    expect(productJsonLd(product).offers.availability).toBe("https://schema.org/OutOfStock");
  });

  it("ajoute la description de l'annonce quand elle existe", () => {
    const avec = testProduct("chateau-cheval-blanc-2016");
    expect(productDescription(avec)).toContain("Pomerol de très grande garde.");

    const sans = { ...testProduct("chateau-cheval-blanc-2016"), description: "" };
    expect(productDescription(sans)).toBe(
      "Château Cheval Blanc 2016, Château Cheval Blanc (Bordeaux). Vins rouges, 75 cl.",
    );
    expect(productDescription(testProduct("krug-grande-cuvee-nv"))).toContain("Krug Grande Cuvée non millésimé");
  });
});

describe("breadcrumbJsonLd", () => {
  it("numérote les maillons à partir de 1 et laisse le dernier sans URL", () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://prestigebottles.fr");
    const data = breadcrumbJsonLd([
      { label: "Accueil", href: "/" },
      { label: "Catalogue", href: "/products" },
      { label: "Bordeaux", href: "/products?region=bordeaux" },
      { label: "Château Pétrus 2018" },
    ]);

    expect(data.itemListElement.map((item) => item.position)).toEqual([1, 2, 3, 4]);
    expect(data.itemListElement[1]).toMatchObject({
      name: "Catalogue",
      item: "https://prestigebottles.fr/products",
    });
    // schema.org : la page courante ne doit pas se lier elle-même.
    expect(data.itemListElement[3]).not.toHaveProperty("item");
  });
});

describe("serializeJsonLd", () => {
  it("empêche une valeur de fermer la balise <script>", () => {
    const product = {
      ...testProduct("chateau-cheval-blanc-2016"),
      description: "</script><script>alert(1)</script>",
    };
    const html = serializeJsonLd(productJsonLd(product));

    expect(html).not.toContain("<");
    expect(html).toContain("\\u003c/script>");
  });

  it("reste un JSON qui se relit à l'identique", () => {
    const data = { name: "a < b", nested: ["<!--"] };
    expect(JSON.parse(serializeJsonLd(data))).toEqual(data);
  });
});
