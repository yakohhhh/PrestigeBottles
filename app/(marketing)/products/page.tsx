import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Breadcrumb } from "@/components/catalog/breadcrumb";
import { AlcoholLegalNotice } from "@/components/alcohol-legal-notice";
import { ProductCard } from "@/components/catalog/product-card";
import { CatalogFilters, CatalogSort, CatalogUrlProvider } from "@/components/catalog/catalog-filters";
import { CatalogSearch } from "@/components/catalog/catalog-search";
import { ProductGridSkeleton } from "@/components/catalog/product-grid-skeleton";
import { CatalogLiveRefresh } from "@/components/catalog/catalog-live-refresh";
import {
  getCatalogFacets,
  parseCatalogParams,
  toApiParams,
  toCatalogResult,
  type CatalogParams,
  type CatalogResult,
} from "@/lib/catalog/query";
import { fetchCatalogPage } from "@/lib/catalog/server";
import { cn } from "@/lib/utils";

/**
 * Catalogue public (#27) : recherche, filtres, tri et pagination pilotés par
 * l'URL, pour que chaque vue filtrée soit partageable. Les références viennent
 * de l'API produits ; la page se re-rend quand le catalogue change (Realtime).
 */

/** Canonique fixée sur `/products` : les variantes filtrées listent le même
 *  catalogue et ne doivent pas être indexées séparément. */
export const metadata: Metadata = {
  title: "Catalogue — bouteilles de prestige en vente",
  description:
    "Grands vins et champagnes de prestige à la vente : Bordeaux, Bourgogne, Champagne, Rhône. Provenance vérifiée et valorisation documentée.",
  alternates: { canonical: "/products" },
};

export default async function ProductsPage({ searchParams }: PageProps<"/products">) {
  const raw = await searchParams;
  const params = parseCatalogParams(raw);

  return (
    <main className="min-h-screen bg-surface-bg pb-20 pt-28">
      {/* Recherche, tri et filtres partagent un même état d'URL. */}
      <CatalogLiveRefresh />
      <CatalogUrlProvider>
        <div className="mx-auto w-full max-w-7xl px-4 sm:px-6">
          <Breadcrumb items={[{ label: "Accueil", href: "/" }, { label: "Catalogue" }]} />

          <div className="mt-6 flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1 className="text-3xl font-bold text-charcoal sm:text-4xl">Catalogue</h1>
              <p className="mt-2 text-slate">
                Vins et champagnes à provenance vérifiée, à partir de 50 €.
              </p>
            </div>
            <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:items-center">
              <CatalogSearch />
              <CatalogSort />
            </div>
          </div>

          <div className="mt-8 flex flex-col gap-8 lg:flex-row">
            <CatalogFilters facets={getCatalogFacets()} />

            <div className="min-w-0 flex-1">
              <Suspense key={JSON.stringify(params)} fallback={<ProductGridSkeleton />}>
                <ProductResults params={params} raw={raw} />
              </Suspense>
            </div>
          </div>

          <div className="mt-16">
            <AlcoholLegalNotice />
          </div>
        </div>
      </CatalogUrlProvider>
    </main>
  );
}

type RawSearchParams = Awaited<PageProps<"/products">["searchParams"]>;

async function loadCatalog(params: CatalogParams): Promise<CatalogResult | null> {
  try {
    return toCatalogResult(await fetchCatalogPage(toApiParams(params)));
  } catch {
    return null;
  }
}

const isFiltered = (params: CatalogParams) =>
  Boolean(params.q || params.type || params.region || params.prixMin !== undefined || params.prixMax !== undefined);

async function ProductResults({ params, raw }: { params: CatalogParams; raw: RawSearchParams }) {
  const result = await loadCatalog(params);

  if (!result) {
    return (
      <div role="status" className="rounded-2xl border border-surface-border bg-surface-card px-6 py-16 text-center">
        <p className="text-lg font-semibold text-charcoal">Catalogue momentanément indisponible</p>
        <p className="mt-1 text-sm text-slate">
          Les références n&apos;ont pas pu être chargées. Réessayez dans quelques instants.
        </p>
      </div>
    );
  }

  const { items, total, page, totalPages } = result;

  if (total === 0 && !isFiltered(params)) {
    return (
      <div role="status" className="rounded-2xl border border-surface-border bg-surface-card px-6 py-16 text-center">
        <p className="text-lg font-semibold text-charcoal">Le catalogue est en préparation</p>
        <p className="mt-1 text-sm text-slate">
          Aucune bouteille n&apos;est en vente pour le moment. Les nouvelles références apparaissent ici dès leur publication.
        </p>
      </div>
    );
  }

  if (total === 0) {
    return (
      <div className="rounded-2xl border border-surface-border bg-surface-card px-6 py-16 text-center">
        <p className="text-lg font-semibold text-charcoal">Aucune bouteille ne correspond</p>
        <p className="mt-1 text-sm text-slate">Élargissez la recherche ou retirez un filtre.</p>
        <Link
          href="/products"
          className="mt-6 inline-flex min-h-11 items-center rounded-full bg-wine px-5 text-sm font-medium text-white transition-colors hover:bg-wine-hover"
        >
          Réinitialiser les filtres
        </Link>
      </div>
    );
  }

  if (items.length === 0) {
    // Page au-delà de la dernière (lien ancien, catalogue réduit entre-temps).
    return (
      <div className="rounded-2xl border border-surface-border bg-surface-card px-6 py-16 text-center">
        <p className="text-lg font-semibold text-charcoal">Cette page n&apos;existe plus</p>
        <Link
          href="/products"
          className="mt-6 inline-flex min-h-11 items-center rounded-full bg-wine px-5 text-sm font-medium text-white transition-colors hover:bg-wine-hover"
        >
          Retour au catalogue
        </Link>
      </div>
    );
  }

  return (
    <>
      <p className="mb-4 text-sm text-slate" aria-live="polite">
        {total} bouteille{total > 1 ? "s" : ""} en vente
      </p>
      <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
        {items.map((product) => (
          <li key={product.slug}>
            <ProductCard product={product} />
          </li>
        ))}
      </ul>
      {totalPages > 1 && <Pagination page={page} totalPages={totalPages} raw={raw} />}
    </>
  );
}

function Pagination({
  page,
  totalPages,
  raw,
}: {
  page: number;
  totalPages: number;
  raw: RawSearchParams;
}) {
  // Conserve filtres et tri : seul `page` change d'un lien à l'autre.
  function hrefFor(target: number) {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(raw)) {
      for (const item of [value ?? []].flat()) query.append(key, item);
    }
    query.set("page", String(target));
    return `/products?${query}`;
  }

  const linkClass =
    "inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border px-4 text-sm transition-colors";
  const idleClass = "border-surface-border text-slate hover:border-wine hover:text-wine";

  return (
    <nav aria-label="Pagination" className="mt-10 flex flex-wrap items-center justify-center gap-2">
      {page > 1 && (
        <Link href={hrefFor(page - 1)} className={cn(linkClass, idleClass)}>
          Précédent
        </Link>
      )}
      {Array.from({ length: totalPages }, (_, index) => index + 1).map((target) => (
        <Link
          key={target}
          href={hrefFor(target)}
          aria-current={target === page ? "page" : undefined}
          className={cn(
            linkClass,
            target === page ? "border-wine bg-wine text-white" : idleClass,
          )}
        >
          {target}
        </Link>
      ))}
      {page < totalPages && (
        <Link href={hrefFor(page + 1)} className={cn(linkClass, idleClass)}>
          Suivant
        </Link>
      )}
    </nav>
  );
}
