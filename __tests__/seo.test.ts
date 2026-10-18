// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";

import robots from "@/app/robots";
import { getSiteUrl } from "@/lib/site-url";
import { apiProduct } from "./helpers/catalog";

const products = [
  apiProduct(),
  apiProduct({ id: "id-2", slug: "krug-grande-cuvee-nv", category: "champagnes", vintage: "NV" }),
  apiProduct({ id: "id-3", slug: "hennessy-paradis", category: "spiritueux" }),
];
const fetchAll = vi.fn(async () => products);
vi.mock("@/lib/catalog/server", () => ({ fetchAllCatalogProducts: () => fetchAll() }));

const { default: sitemap } = await import("@/app/sitemap");

describe("SEO (#38)", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("génère le sitemap avec l'accueil, le catalogue et toutes les fiches produit", async () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://prestige.example");

    const urls = (await sitemap()).map(({ url }) => url);

    expect(urls).toContain("https://prestige.example/");
    expect(urls).toContain("https://prestige.example/products");
    expect(urls).toContain("https://prestige.example/products/chateau-petrus-2018");
    expect(urls).toContain("https://prestige.example/products/krug-grande-cuvee-nv");
    // Hors périmètre (spiritueux) : jamais indexé.
    expect(urls).not.toContain("https://prestige.example/products/hennessy-paradis");
    expect(urls.some((url) => /\/(dashboard|admin|login|cart)/.test(url))).toBe(false);
  });

  it("publie les pages fixes même si le catalogue est injoignable", async () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://prestige.example");
    fetchAll.mockRejectedValueOnce(new Error("backend arrêté"));
    const urls = (await sitemap()).map(({ url }) => url);
    expect(urls).toEqual(["https://prestige.example/", "https://prestige.example/products"]);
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
