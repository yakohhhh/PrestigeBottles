/**
 * Lecture du catalogue côté serveur (pages publiques, sitemap) : même API
 * produits que le navigateur, sans passer par le réseau public.
 *
 * - backend embarqué (Vercel) : appel direct du gestionnaire `/api/embedded`,
 *   avec les mêmes validations et limites que `/backend-api/*` ;
 * - backend NestJS : requête HTTP vers `getServerApiBase()`, IP cliente
 *   transmise signée (même chaîne de confiance que le proxy).
 *
 * Routes publiques uniquement : aucun cookie ni jeton n'est relayé.
 */

import { headers } from "next/headers";
import { NextRequest } from "next/server";
import type { PaginatedProducts, Product, ProductCategory, ListProductsParams } from "@/lib/api";
import { queryString } from "@/lib/api";
import { getServerApiBase } from "@/lib/auth/server";
import { getTrustedClientIp } from "@/lib/auth/client-ip";
import { isEmbeddedBackend } from "@/lib/server/embedded-mode";
import { proxyClientHeaders } from "@/backend/src/common/proxy-client-ip";

export class CatalogUnavailableError extends Error {
  constructor(readonly status: number) {
    super(`Catalogue indisponible (${status})`);
    this.name = "CatalogUnavailableError";
  }
}

interface GetOptions {
  /**
   * Relaie l'IP cliente de la requête en cours (rate limiting par visiteur).
   * Faux hors requête : sitemap mis en cache, build.
   */
  forwardClientIp?: boolean;
}

async function backendGet<T>(
  path: string,
  search = "",
  { forwardClientIp = true }: GetOptions = {},
): Promise<{ status: number; data: T | null }> {
  const incoming = forwardClientIp ? new Headers(await headers()) : new Headers();

  if (isEmbeddedBackend()) {
    const { GET } = await import("@/app/api/embedded/[...path]/route");
    const forwarded = new Headers({ accept: "application/json" });
    // Seule l'IP posée par la plateforme sert au rate limiting (cf. getTrustedClientIp).
    const realIp = incoming.get("x-real-ip");
    if (realIp) forwarded.set("x-real-ip", realIp);
    const response = await GET(
      new NextRequest(`http://internal/api/embedded/${path}${search}`, { headers: forwarded }),
      { params: Promise.resolve({ path: path.split("/") }) },
    );
    return { status: response.status, data: response.ok ? ((await response.json()) as T) : null };
  }

  const url = new URL(`${getServerApiBase()}/${path}${search}`);
  const response = await fetch(url, {
    headers: {
      accept: "application/json",
      ...proxyClientHeaders(getTrustedClientIp({ headers: incoming }), "GET", url.pathname),
    },
    // Pages : données fraîches à chaque requête. Sitemap : cache horaire.
    ...(forwardClientIp ? { cache: "no-store" as const } : { next: { revalidate: 3600 } }),
    signal: AbortSignal.timeout(10_000),
  });
  return { status: response.status, data: response.ok ? ((await response.json()) as T) : null };
}

export async function fetchCatalogPage(
  params: ListProductsParams,
  options?: GetOptions,
): Promise<PaginatedProducts> {
  const { status, data } = await backendGet<PaginatedProducts>("products", queryString(params), options);
  if (!data) throw new CatalogUnavailableError(status);
  return data;
}

/** Fiche par slug ; `null` si la référence n'existe pas (ou plus). */
export async function fetchCatalogProduct(slug: string): Promise<Product | null> {
  const { status, data } = await backendGet<Product>(`products/${encodeURIComponent(slug)}`);
  if (status === 404) return null;
  if (!data) throw new CatalogUnavailableError(status);
  return data;
}

export async function fetchCatalogCategories(): Promise<ProductCategory[]> {
  const { status, data } = await backendGet<ProductCategory[]>("categories");
  if (!data) throw new CatalogUnavailableError(status);
  return data;
}

/** Toutes les références actives (sitemap), page par page, hors requête. */
export async function fetchAllCatalogProducts(maxPages = 50): Promise<Product[]> {
  const options = { forwardClientIp: false };
  const first = await fetchCatalogPage({ page: 1, pageSize: 100 }, options);
  const items = [...first.items];
  for (let page = 2; page <= Math.min(first.totalPages, maxPages); page++) {
    items.push(...(await fetchCatalogPage({ page, pageSize: 100 }, options)).items);
  }
  return items;
}
