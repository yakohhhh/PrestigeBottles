import type { Metadata } from "next";

import type { FeaturedProduct } from "@/lib/product-catalog";
import { DEFAULT_OG_IMAGE, getSiteUrl, SITE_NAME } from "@/lib/site-config";

export function productPath(product: FeaturedProduct): string {
  return `/products/${product.id}`;
}

export function buildProductMetadata(product: FeaturedProduct): Metadata {
  const title = `${product.name} ${product.millesime}`;
  const path = productPath(product);

  return {
    title,
    description: product.description,
    alternates: { canonical: path },
    openGraph: {
      type: "website",
      locale: "fr_FR",
      siteName: SITE_NAME,
      title,
      description: product.description,
      url: path,
      images: [DEFAULT_OG_IMAGE],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description: product.description,
      images: [DEFAULT_OG_IMAGE.url],
    },
  };
}

export function buildProductJsonLd(product: FeaturedProduct) {
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: `${product.name} ${product.millesime}`,
    description: product.description,
    category: "Vin de collection",
    url: new URL(productPath(product), getSiteUrl()).toString(),
    additionalProperty: [
      {
        "@type": "PropertyValue",
        name: "Appellation",
        value: product.appellation,
      },
      {
        "@type": "PropertyValue",
        name: "Région",
        value: product.region,
      },
      {
        "@type": "PropertyValue",
        name: "Millésime",
        value: String(product.millesime),
      },
      {
        "@type": "PropertyValue",
        name: "Estimation indicative",
        value: `${product.valeur} EUR`,
      },
    ],
  };
}

/** Empêche une chaîne issue des données de fermer la balise script JSON-LD. */
export function serializeJsonLd(value: unknown): string {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}
