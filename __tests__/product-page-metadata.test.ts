// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Product as ApiProduct } from "@/lib/api";
import { apiProduct } from "./helpers/catalog";

// La fiche lit le catalogue côté serveur : l'API est simulée ici.
const catalog = new Map<string, ApiProduct>();
vi.mock("@/lib/catalog/server", () => ({
  fetchCatalogProduct: vi.fn(async (slug: string) => catalog.get(slug) ?? null),
  fetchCatalogPage: vi.fn(async () => ({ items: [...catalog.values()], total: catalog.size, page: 1, pageSize: 5, totalPages: 1 })),
}));

const { default: ProductPage, generateMetadata } = await import("@/app/(marketing)/products/[slug]/page");

beforeEach(() => {
  catalog.clear();
  for (const product of [
    apiProduct(),
    apiProduct({ id: "id-2", slug: "romanee-conti-2019", name: "Romanée-Conti Grand Cru", brand: "Domaine de la Romanée-Conti", region: "Bourgogne", vintage: "2019" }),
    apiProduct({ id: "id-3", slug: "hennessy-paradis", name: "Hennessy Paradis", category: "spiritueux", subcategory: "cognacs" }),
    apiProduct({ id: "id-4", slug: "inactif-2020", isActive: false }),
  ]) {
    catalog.set(product.slug, product);
  }
});

describe("route /products/[slug]", () => {
  it("renvoie une page introuvable pour un slug inconnu", async () => {
    // notFound() lève ; on vérifie que le rendu ne renvoie pas une page valide.
    await expect(
      ProductPage({ params: Promise.resolve({ slug: "bouteille-inexistante" }) } as never),
    ).rejects.toThrow();
  });

  it("ferme la route aux spiritueux et aux références inactives", async () => {
    for (const slug of ["hennessy-paradis", "inactif-2020"]) {
      await expect(ProductPage({ params: Promise.resolve({ slug }) } as never)).rejects.toThrow();
    }
  });

  it("rend la fiche d'une référence du catalogue", async () => {
    await expect(
      ProductPage({ params: Promise.resolve({ slug: "chateau-petrus-2018" }) } as never),
    ).resolves.toBeTruthy();
  });
});

describe("generateMetadata", () => {
  it("compose titre, description et canonique depuis le produit", async () => {
    const meta = await generateMetadata({
      params: Promise.resolve({ slug: "chateau-petrus-2018" }),
    } as never);

    expect(meta.title).toBe("Château Pétrus 2018 — Château Pétrus");
    expect(meta.description).toContain("Château Pétrus (Bordeaux)");
    expect(meta.alternates?.canonical).toBe("/products/chateau-petrus-2018");
  });

  it("remplit Open Graph et la carte Twitter avec le premier visuel", async () => {
    const meta = await generateMetadata({
      params: Promise.resolve({ slug: "romanee-conti-2019" }),
    } as never);

    expect(meta.openGraph).toMatchObject({
      siteName: "PrestigeBottles",
      locale: "fr_FR",
      url: "/products/romanee-conti-2019",
    });
    expect(meta.openGraph?.images).toHaveLength(1);
    expect(meta.twitter).toMatchObject({ card: "summary_large_image" });
  });

  it("dégrade proprement sur un slug inconnu ou un catalogue injoignable", async () => {
    const meta = await generateMetadata({
      params: Promise.resolve({ slug: "bouteille-inexistante" }),
    } as never);
    expect(meta.title).toBe("Bouteille introuvable");

    const { fetchCatalogProduct } = await import("@/lib/catalog/server");
    vi.mocked(fetchCatalogProduct).mockRejectedValueOnce(new Error("down"));
    const fallback = await generateMetadata({ params: Promise.resolve({ slug: "chateau-petrus-2018" }) } as never);
    expect(fallback.title).toBe("Bouteille introuvable");
  });
});
