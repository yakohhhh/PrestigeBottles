// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";

import robots from "@/app/robots";
import sitemap from "@/app/sitemap";
import { getAllProducts } from "@/lib/catalog/products";
import { getSiteUrl } from "@/lib/site-url";

describe("SEO (#38)", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("génère le sitemap avec l'accueil, le catalogue et toutes les fiches produit", () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://prestige.example");

    const urls = sitemap().map(({ url }) => url);

    expect(urls).toContain("https://prestige.example/");
    expect(urls).toContain("https://prestige.example/products");
    for (const product of getAllProducts()) {
      expect(urls).toContain(`https://prestige.example/products/${product.slug}`);
    }
    expect(urls.some((url) => /\/(dashboard|admin|login|cart)/.test(url))).toBe(false);
  });

  it("configure robots.txt sans exposer les espaces privés", () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://prestige.example");

    const result = robots();
    expect(result).toMatchObject({
      rules: { userAgent: "*", allow: "/" },
      sitemap: "https://prestige.example/sitemap.xml",
      host: "https://prestige.example",
    });
    const disallow = (Array.isArray(result.rules) ? result.rules[0] : result.rules).disallow;
    // Sans barre finale : « /login/ » ne couvrirait pas la page « /login ».
    expect(disallow).toEqual(expect.arrayContaining(["/dashboard", "/admin", "/api/", "/login", "/reset-password"]));
  });

  it("ajoute https:// à un domaine sans protocole et ignore une valeur invalide", () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "prestige.example");
    expect(getSiteUrl()).toBe("https://prestige.example");

    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "http://exa mple");
    vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", "prestige.vercel.app");
    expect(getSiteUrl()).toBe("https://prestige.vercel.app");
  });
});
