import type { MetadataRoute } from "next";

import { FEATURED_PRODUCTS } from "@/lib/product-catalog";
import { productPath } from "@/lib/seo";
import { getSiteUrl } from "@/lib/site-config";

export default function sitemap(): MetadataRoute.Sitemap {
  const origin = getSiteUrl();

  return [
    {
      url: new URL("/", origin).toString(),
      changeFrequency: "weekly",
      priority: 1,
    },
    ...FEATURED_PRODUCTS.map((product) => ({
      url: new URL(productPath(product), origin).toString(),
      changeFrequency: "weekly" as const,
      priority: 0.8,
    })),
  ];
}
