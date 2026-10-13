import { afterEach, describe, expect, it, vi } from "vitest";

import robots from "@/app/robots";
import sitemap from "@/app/sitemap";
import {
  FEATURED_PRODUCTS,
  getFeaturedProduct,
} from "@/lib/product-catalog";
import {
  buildProductJsonLd,
  buildProductMetadata,
  productPath,
  serializeJsonLd,
} from "@/lib/seo";
import { getSiteUrl } from "@/lib/site-config";

describe("SEO (#38)", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("génère le sitemap avec l'accueil et toutes les pages produit publiques", () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://prestige.example");

    const entries = sitemap();
    const urls = entries.map(({ url }) => url);

    expect(urls).toContain("https://prestige.example/");
    for (const product of FEATURED_PRODUCTS) {
      expect(urls).toContain(`https://prestige.example${productPath(product)}`);
    }
    expect(urls.some((url) => url.includes("/dashboard"))).toBe(false);
  });

  it("configure robots.txt sans exposer les espaces privés", () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://prestige.example");

    expect(robots()).toMatchObject({
      rules: {
        userAgent: "*",
        allow: "/",
        disallow: expect.arrayContaining(["/dashboard/", "/admin/", "/api/"]),
      },
      sitemap: "https://prestige.example/sitemap.xml",
      host: "https://prestige.example",
    });
  });

  it("produit des metadata uniques, canoniques et partageables", () => {
    const margaux = getFeaturedProduct("chateau-margaux-2015");
    const petrus = getFeaturedProduct("petrus-2010");
    expect(margaux).toBeDefined();
    expect(petrus).toBeDefined();

    const margauxMetadata = buildProductMetadata(margaux!);
    const petrusMetadata = buildProductMetadata(petrus!);

    expect(margauxMetadata).toMatchObject({
      title: "Château Margaux 2015",
      alternates: { canonical: "/products/chateau-margaux-2015" },
      openGraph: {
        title: "Château Margaux 2015",
        images: [expect.objectContaining({ url: "/image2.png" })],
      },
    });
    expect(petrusMetadata.title).not.toBe(margauxMetadata.title);
  });

  it("génère un Product JSON-LD et neutralise les fermetures de script", () => {
    const product = {
      ...FEATURED_PRODUCTS[0],
      description: "Millésime <\/script><script>alert(1)<\/script>",
    };
    const jsonLd = buildProductJsonLd(product);
    const serialized = serializeJsonLd(jsonLd);

    expect(jsonLd).toMatchObject({
      "@context": "https://schema.org",
      "@type": "Product",
      name: "Château Margaux 2015",
    });
    expect(serialized).not.toContain("<");
    expect(serialized).toContain("\\u003c/script>");
  });

  it("utilise une URL Vercel valide quand l'URL publique n'est pas définie", () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "");
    vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", "prestige.example");

    expect(getSiteUrl().toString()).toBe("https://prestige.example/");
  });
});
