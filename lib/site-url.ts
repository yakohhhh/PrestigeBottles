/**
 * Origine canonique du site, pour les URLs absolues exigées par le SEO
 * (`metadataBase`, Open Graph, JSON-LD, sitemap, robots.txt).
 *
 * Ordre de résolution :
 * 1. `NEXT_PUBLIC_SITE_URL` — le domaine définitif, une fois qu'il existe ;
 * 2. `VERCEL_PROJECT_PRODUCTION_URL` — domaine stable de production fourni
 *    par Vercel (contrairement à `VERCEL_URL`, propre à chaque déploiement,
 *    qui produirait des canoniques différentes à chaque build) ;
 * 3. localhost, en développement.
 *
 * Une valeur sans protocole reçoit `https://` ; une valeur invalide est ignorée.
 */
const DEV_ORIGIN = "http://localhost:3000";

function toOrigin(value: string | undefined): string | undefined {
  const raw = value?.trim();
  if (!raw) return undefined;
  try {
    return new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`).origin;
  } catch {
    return undefined;
  }
}

export function getSiteUrl(): string {
  return toOrigin(process.env.NEXT_PUBLIC_SITE_URL)
    ?? toOrigin(process.env.VERCEL_PROJECT_PRODUCTION_URL)
    ?? DEV_ORIGIN;
}

/** URL absolue d'un chemin interne (`/products/x` → `https://…/products/x`). */
export function absoluteUrl(path: string): string {
  return new URL(path, getSiteUrl()).toString();
}
