import type { MetadataRoute } from "next";

import { getAllProducts } from "@/lib/catalog/products";
import { absoluteUrl } from "@/lib/site-url";

/** Pages publiques indexables : accueil, catalogue et fiches produit (#38). */
export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: absoluteUrl("/"), changeFrequency: "weekly", priority: 1 },
    { url: absoluteUrl("/products"), changeFrequency: "daily", priority: 0.9 },
    ...getAllProducts().map((product) => ({
      url: absoluteUrl(`/products/${product.slug}`),
      changeFrequency: "weekly" as const,
      priority: 0.8,
    })),
  ];
}
