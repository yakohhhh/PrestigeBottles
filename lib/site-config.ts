export const SITE_NAME = "PrestigeBottles";
export const SITE_DESCRIPTION =
  "Valorisez votre cave à vin grâce à des données de marché vérifiées, des scores de confiance et des rapports patrimoniaux.";

export const DEFAULT_SITE_URL = "http://localhost:3000";

/**
 * Origine publique utilisée par les URL canoniques, le sitemap et robots.txt.
 * Vercel fournit automatiquement une URL de production ; en local, la valeur
 * de repli garde les métadonnées valides sans inventer un domaine public.
 */
export function getSiteUrl(): URL {
  const configured =
    process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
    process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim() ||
    process.env.VERCEL_URL?.trim();

  if (!configured) return new URL(DEFAULT_SITE_URL);

  const withProtocol = /^https?:\/\//i.test(configured)
    ? configured
    : `https://${configured}`;

  try {
    return new URL(withProtocol);
  } catch {
    return new URL(DEFAULT_SITE_URL);
  }
}

export const DEFAULT_OG_IMAGE = {
  url: "/image2.png",
  width: 885,
  height: 500,
  alt: "Cave à vin PrestigeBottles",
} as const;
