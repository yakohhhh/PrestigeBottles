import type { MetadataRoute } from "next";

import { fetchAllCatalogProducts } from "@/lib/catalog/server";
import { isEligibleProduct } from "@/lib/catalog/products";
import { absoluteUrl } from "@/lib/site-url";

/** Régénéré toutes les heures : les nouvelles références y entrent sans redéploiement. */
export const revalidate = 3600;

/** Pages publiques indexables : accueil, catalogue et fiches produit (#38). */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // Catalogue injoignable (base non configurée, backend arrêté) : les pages
  // fixes restent publiées, les fiches reviendront au prochain passage.
  const products = await fetchAllCatalogProducts().catch(() => []);
  return [
    { url: absoluteUrl("/"), changeFrequency: "weekly", priority: 1 },
    { url: absoluteUrl("/products"), changeFrequency: "daily", priority: 0.9 },
    ...products.filter(isEligibleProduct).map((product) => ({
      url: absoluteUrl(`/products/${product.slug}`),
      lastModified: product.updatedAt,
      changeFrequency: "weekly" as const,
      priority: 0.8,
    })),
  ];
}
