import type { MetadataRoute } from "next";

import { getSiteUrl } from "@/lib/site-url";

/**
 * Espaces privés ou sans intérêt pour un moteur (#38). Les préfixes n'ont pas
 * de barre finale : « /login/ » ne couvrirait pas « /login ». Ces pages portent
 * aussi `robots: noindex` dans leurs métadonnées.
 */
const PRIVATE_PATHS = [
  "/admin",
  "/api/",
  "/backend-api/",
  "/cart",
  "/dashboard",
  "/design-system",
  "/forgot-password",
  "/login",
  "/register",
  "/reset-password",
];

export default function robots(): MetadataRoute.Robots {
  const origin = getSiteUrl();

  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: PRIVATE_PATHS,
    },
    sitemap: `${origin}/sitemap.xml`,
    host: origin,
  };
}
