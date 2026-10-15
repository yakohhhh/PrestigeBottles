/**
 * Origine canonique du site, pour les URLs absolues exigées par le SEO
 * (`metadataBase`, Open Graph, JSON-LD).
 *
 * Ordre de résolution :
 * 1. `NEXT_PUBLIC_SITE_URL` — le domaine définitif, une fois qu'il existe ;
 * 2. `VERCEL_PROJECT_PRODUCTION_URL` — domaine stable de production fourni
 *    par Vercel (contrairement à `VERCEL_URL`, propre à chaque déploiement,
 *    qui produirait des canoniques différentes à chaque build) ;
 * 3. localhost, en développement.
 */
const DEV_ORIGIN = "http://localhost:3000";

export function getSiteUrl(): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (configured) {
    return configured.replace(/\/$/, "");
  }

  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  if (vercel) {
    return `https://${vercel.replace(/\/$/, "")}`;
  }

  return DEV_ORIGIN;
}

/** URL absolue d'un chemin interne (`/products/x` → `https://…/products/x`). */
export function absoluteUrl(path: string): string {
  return new URL(path, getSiteUrl()).toString();
}
