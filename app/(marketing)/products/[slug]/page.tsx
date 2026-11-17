import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BadgeCheck, MapPin } from "lucide-react";
import { Breadcrumb } from "@/components/catalog/breadcrumb";
import { ProductGallery } from "@/components/catalog/product-gallery";
import { AddToCart } from "@/components/catalog/add-to-cart";
import { isFeatureEnabled } from "@/lib/features";
import { ProductCard } from "@/components/catalog/product-card";
import {
  breadcrumbJsonLd,
  productDescription,
  productJsonLd,
  serializeJsonLd,
} from "@/lib/catalog/structured-data";
import { AlcoholLegalNotice } from "@/components/alcohol-legal-notice";
import { CatalogLiveRefresh } from "@/components/catalog/catalog-live-refresh";
import {
  getProductCategory,
  isEligibleProduct,
  regionLabel,
  toCatalogProduct,
  type Product,
} from "@/lib/catalog/products";
import { toCatalogResult } from "@/lib/catalog/query";
import { fetchCatalogPage, fetchCatalogProduct } from "@/lib/catalog/server";

/**
 * Fiche produit publique (#28), lue dans l'API produits à chaque requête :
 * prix et stock sont toujours ceux du catalogue. Une référence absente,
 * inactive ou hors périmètre (spiritueux, < 50 €) renvoie un 404.
 *
 * La page n'est pas pré-rendue : le layout racine appelle `connection()`
 * pour produire un nonce CSP frais à chaque requête (`docs/security-headers.md`).
 */

/** `null` : introuvable. Lève si le catalogue est injoignable (page d'erreur). */
async function loadProduct(slug: string): Promise<Product | null> {
  const product = await fetchCatalogProduct(slug);
  if (!product || !product.isActive || !isEligibleProduct(product)) return null;
  return toCatalogProduct(product);
}

/** Même région d'abord, au prix le plus proche ; le produit courant exclu. */
async function loadSimilar(product: Product, limit = 4): Promise<Product[]> {
  try {
    const page = toCatalogResult(
      await fetchCatalogPage({ region: product.region, pageSize: limit + 1, inStock: true }),
    );
    return page.items
      .filter((item) => item.slug !== product.slug)
      .sort((a, b) => Math.abs(a.prix - product.prix) - Math.abs(b.prix - product.prix))
      .slice(0, limit);
  } catch {
    return [];
  }
}

const euro = new Intl.NumberFormat("fr-FR", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 0,
});

function buildBreadcrumb(product: Product) {
  const category = getProductCategory(product);
  return [
    { label: "Accueil", href: "/" },
    { label: "Catalogue", href: "/products" },
    { label: category.label, href: `/products?region=${category.slug}` },
    { label: `${product.nom} ${product.millesime}` },
  ];
}

export async function generateMetadata({
  params,
}: PageProps<"/products/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const product = await loadProduct(slug).catch(() => null);

  if (!product) {
    return { title: "Bouteille introuvable" };
  }

  const title = `${product.nom} ${product.millesime} — ${product.producteur}`;
  const description = productDescription(product);
  const url = `/products/${product.slug}`;

  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      type: "website",
      url,
      title,
      description,
      siteName: "PrestigeBottles",
      locale: "fr_FR",
      images: product.images.slice(0, 1).map((image) => ({
        url: image.src,
        alt: image.alt,
      })),
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: product.images.slice(0, 1).map((image) => image.src),
    },
  };
}

const CARACTERISTIQUES_LABELS: Record<keyof Product["caracteristiques"], string> = {
  producteur: "Producteur",
  type: "Type",
  millesime: "Millésime",
  contenance: "Contenance",
  degre: "Degré",
  format: "Format",
};

export default async function ProductPage({ params }: PageProps<"/products/[slug]">) {
  const { slug } = await params;
  const product = await loadProduct(slug);

  if (!product) {
    notFound();
  }

  const similaires = await loadSimilar(product);
  const breadcrumb = buildBreadcrumb(product);

  return (
    <main className="min-h-screen bg-surface-bg pb-20 pt-28">
      {/* Données structurées : consommées par les moteurs, invisibles à l'écran. */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(productJsonLd(product)) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumbJsonLd(breadcrumb)) }}
      />

      <CatalogLiveRefresh productId={product.id} />

      <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
        <Breadcrumb items={breadcrumb} />

        <div className="mt-8 grid gap-10 md:grid-cols-2 lg:gap-14">
          <ProductGallery images={product.images} productName={product.nom} />

          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-wine">
              {product.producteur}
            </p>
            <h1 className="mt-2 text-3xl font-bold text-charcoal sm:text-4xl">
              {product.nom}{" "}
              <span className="text-slate">{product.millesime}</span>
            </h1>

            <p className="mt-3 flex items-center gap-1.5 text-sm text-slate">
              <MapPin className="h-4 w-4 shrink-0" aria-hidden="true" />
              {regionLabel(product.region)} · {product.type}
            </p>

            <p className="mt-6 flex items-baseline gap-3">
              <span className="text-3xl font-bold text-charcoal">{euro.format(product.prix)}</span>
              {product.prixBarre && (
                <span className="text-lg text-slate line-through">
                  <span className="sr-only">au lieu de </span>
                  {euro.format(product.prixBarre)}
                </span>
              )}
            </p>
            <p className="mt-1 text-sm text-slate">
              {product.quantite === 0
                ? "Épuisé"
                : product.quantite > 1
                  ? `${product.quantite} bouteilles disponibles`
                  : "Dernière bouteille disponible"}
            </p>

            {product.description && (
              <p className="mt-6 text-base leading-relaxed text-charcoal/80">
                {product.description}
              </p>
            )}

            <p className="mt-4 flex items-center gap-1.5 text-sm text-slate">
              <BadgeCheck className="h-4 w-4 shrink-0 text-olive" aria-hidden="true" />
              Vendu et expédié par Prestige Bottles
            </p>

            {isFeatureEnabled("cart") && <AddToCart product={product} />}

            <section className="mt-10" aria-labelledby="caracteristiques">
              <h2 id="caracteristiques" className="text-lg font-semibold text-charcoal">
                Caractéristiques
              </h2>
              <dl className="mt-4 divide-y divide-surface-border border-y border-surface-border">
                {(
                  Object.keys(CARACTERISTIQUES_LABELS) as (keyof Product["caracteristiques"])[]
                ).map((key) => (
                  <div key={key} className="flex justify-between gap-6 py-3 text-sm">
                    <dt className="text-slate">{CARACTERISTIQUES_LABELS[key]}</dt>
                    <dd className="text-right font-medium text-charcoal">
                      {product.caracteristiques[key]}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          </div>
        </div>

        {similaires.length > 0 && (
          <section className="mt-20" aria-labelledby="similaires">
            <h2 id="similaires" className="text-2xl font-bold text-charcoal">
              Produits similaires
            </h2>
            <p className="mt-1 text-sm text-slate">
              D&apos;autres bouteilles de la même région ou du même type.
            </p>
            <ul className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {similaires.map((similaire) => (
                <li key={similaire.slug}>
                  <ProductCard product={similaire} />
                </li>
              ))}
            </ul>
          </section>
        )}

        <div className="mt-16">
          <AlcoholLegalNotice />
        </div>
      </div>
    </main>
  );
}
