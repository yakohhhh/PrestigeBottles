import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Breadcrumb } from "@/components/catalog/breadcrumb";
import { AlcoholLegalNotice } from "@/components/alcohol-legal-notice";
import { ProductCard } from "@/components/catalog/product-card";
import { CatalogFilters, CatalogSort, CatalogUrlProvider } from "@/components/catalog/catalog-filters";
import { CatalogSearch } from "@/components/catalog/catalog-search";
import { CATALOG_GRID, ProductGridSkeleton } from "@/components/catalog/product-grid-skeleton";
import { Button } from "@/components/ui/button";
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
    <main className="min-h-screen bg-paper pb-24 pt-28 sm:pt-32">
      {/* Recherche, tri et filtres partagent un même état d'URL. */}
      <CatalogLiveRefresh />
      <CatalogUrlProvider>
        <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
          <Breadcrumb items={[{ label: "Accueil", href: "/" }, { label: "Catalogue" }]} />

          <header className="mt-8 flex flex-col gap-8 border-b border-line pb-8 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <p className="label font-mono text-gold-ink">Provenance vérifiée · dès 50 €</p>
              <h1 className="display font-display mt-4 text-[clamp(2.75rem,7vw,5rem)] text-ink">
                Catalogue <em className="block text-slate">vins &amp; champagnes</em>
              </h1>
            </div>
            <div className="flex w-full flex-col gap-3 sm:flex-row sm:items-center lg:w-auto">
              <CatalogSearch />
              <CatalogSort />
            </div>
          </header>

          <div className="mt-8 flex flex-col gap-8 lg:mt-10 lg:flex-row lg:gap-12">
            <CatalogFilters facets={getCatalogFacets()} />

            <div className="min-w-0 flex-1">
              <Suspense key={JSON.stringify(params)} fallback={<ProductGridSkeleton />}>
                <ProductResults params={params} raw={raw} />
              </Suspense>
            </div>
          </div>

          <div className="mt-20">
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

/** État sans grille (vide, indisponible) : un bloc entre deux filets, pas une carte. */
function CatalogNotice({
  title,
  detail,
  action,
  status = false,
}: {
  title: string;
  detail?: string;
  action?: { label: string; href: string };
  status?: boolean;
}) {
  return (
    <div role={status ? "status" : undefined} className="border-y border-line py-16 sm:py-24">
      <p className="label font-mono text-slate">Catalogue</p>
      <p className="mt-4 max-w-xl font-display text-3xl leading-[1.05] tracking-[-0.025em] text-ink sm:text-4xl">
        {title}
      </p>
      {detail && <p className="mt-3 max-w-md text-sm leading-relaxed text-slate">{detail}</p>}
      {action && (
        <Button asChild className="mt-8">
          <Link href={action.href}>{action.label}</Link>
        </Button>
      )}
    </div>
  );
}

async function ProductResults({ params, raw }: { params: CatalogParams; raw: RawSearchParams }) {
  const result = await loadCatalog(params);

  if (!result) {
    return (
      <CatalogNotice
        status
        title="Catalogue momentanément indisponible"
        detail="Les références n'ont pas pu être chargées. Réessayez dans quelques instants."
      />
    );
  }

  const { items, total, page, totalPages } = result;

  if (total === 0 && !isFiltered(params)) {
    return (
      <CatalogNotice
        status
        title="Le catalogue est en préparation"
        detail="Aucune bouteille n'est en vente pour le moment. Les nouvelles références apparaissent ici dès leur publication."
      />
    );
  }

  if (total === 0) {
    return (
      <CatalogNotice
        title="Aucune bouteille ne correspond"
        detail="Élargissez la recherche ou retirez un filtre."
        action={{ label: "Réinitialiser les filtres", href: "/products" }}
      />
    );
  }

  if (items.length === 0) {
    // Page au-delà de la dernière (lien ancien, catalogue réduit entre-temps).
    return (
      <CatalogNotice
        title="Cette page n'existe plus"
        action={{ label: "Retour au catalogue", href: "/products" }}
      />
    );
  }

  return (
    <>
      <div className="mb-8 flex items-baseline justify-between gap-4 border-b border-line pb-3 font-mono text-xs tabular-nums text-slate">
        <p aria-live="polite">
          {total} bouteille{total > 1 ? "s" : ""} en vente
        </p>
        {totalPages > 1 && (
          <p aria-hidden="true">
            {page} / {totalPages}
          </p>
        )}
      </div>
      <ul className={CATALOG_GRID}>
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
    "inline-flex h-11 min-w-11 items-center justify-center rounded-md border px-3 font-mono text-xs tabular-nums transition-colors duration-300";
  const idleClass = "border-line text-slate hover:border-wine hover:text-wine";
  const stepClass = cn(linkClass, idleClass, "px-4 uppercase tracking-[0.12em]");

  return (
    <nav
      aria-label="Pagination"
      className="mt-16 flex flex-wrap items-center justify-center gap-2 border-t border-line pt-8"
    >
      {page > 1 && (
        <Link href={hrefFor(page - 1)} className={stepClass}>
          Précédent
        </Link>
      )}
      {Array.from({ length: totalPages }, (_, index) => index + 1).map((target) => (
        <Link
          key={target}
          href={hrefFor(target)}
          aria-current={target === page ? "page" : undefined}
          className={cn(linkClass, target === page ? "border-ink bg-ink text-paper-hi" : idleClass)}
        >
          {target}
        </Link>
      ))}
      {page < totalPages && (
        <Link href={hrefFor(page + 1)} className={stepClass}>
          Suivant
        </Link>
      )}
    </nav>
  );
}
