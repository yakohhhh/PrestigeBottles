// @vitest-environment node
import { describe, expect, it } from "vitest";
import ProductPage, {
  dynamicParams,
  generateMetadata,
  generateStaticParams,
} from "@/app/(marketing)/products/[slug]/page";
import { getAllProducts } from "@/lib/catalog/products";

describe("route /products/[slug]", () => {
  it("énumère exactement les slugs du catalogue", () => {
    const params = generateStaticParams();
    expect(params).toHaveLength(getAllProducts().length);
    expect(params.map((p) => p.slug).sort()).toEqual(
      getAllProducts().map((product) => product.slug).sort(),
    );
  });

  it("ferme la route aux slugs hors catalogue", () => {
    // `dynamicParams = false` : un slug non énuméré doit donner un 404,
    // pas une tentative de rendu.
    expect(dynamicParams).toBe(false);
  });

  it("renvoie une page introuvable pour un slug inconnu", async () => {
    // notFound() lève ; on vérifie que le rendu ne renvoie pas une page valide.
    await expect(
      ProductPage({ params: Promise.resolve({ slug: "bouteille-inexistante" }) } as never),
    ).rejects.toThrow();
  });
});

describe("generateMetadata", () => {
  it("compose titre, description et canonique depuis le produit", async () => {
    const meta = await generateMetadata({
      params: Promise.resolve({ slug: "chateau-petrus-2018" }),
    } as never);

    expect(meta.title).toBe("Château Pétrus 2018 — Pomerol");
    expect(meta.description).toContain("Pomerol (Bordeaux)");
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

  it("dégrade proprement sur un slug inconnu au lieu de lever", async () => {
    const meta = await generateMetadata({
      params: Promise.resolve({ slug: "bouteille-inexistante" }),
    } as never);
    expect(meta.title).toBe("Bouteille introuvable");
  });
});
