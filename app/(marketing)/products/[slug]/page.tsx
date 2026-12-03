import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BadgeCheck } from "lucide-react";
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

  const facts: [string, string][] = [
    ["Région", regionLabel(product.region)],
    ...(Object.keys(CARACTERISTIQUES_LABELS) as (keyof Product["caracteristiques"])[]).map(
      (key): [string, string] => [CARACTERISTIQUES_LABELS[key], product.caracteristiques[key]],
    ),
  ];

  return (
    <main className="min-h-screen bg-paper pb-24 pt-28 sm:pt-32">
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

      <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Téléphone : fil d'ariane, galerie, puis la fiche. À partir de `lg`,
            la galerie tient sept colonnes et la fiche, collante, les cinq autres. */}
        <div className="flex flex-col gap-y-6 lg:grid lg:grid-cols-12 lg:items-start lg:gap-x-12 xl:gap-x-16">
          <div className="order-2 lg:order-none lg:col-span-7">
            <ProductGallery images={product.images} productName={product.nom} />
          </div>

          <div className="contents lg:sticky lg:top-28 lg:col-span-5 lg:block">
            <div className="order-1 lg:order-none">
              <Breadcrumb items={breadcrumb} />
            </div>

            <div className="order-3 lg:order-none lg:mt-8">
              <p className="label font-mono text-gold-ink">
                {regionLabel(product.region)} · {product.type}
              </p>
              <h1 className="display font-display mt-4 text-[clamp(2.25rem,4.2vw,3.5rem)] text-ink">
                {product.nom}{" "}
                <span className="block italic text-slate">{product.millesime}</span>
              </h1>
              {product.producteur !== product.nom && (
                <p className="mt-4 text-sm text-slate">{product.producteur}</p>
              )}

              <div className="mt-8 flex flex-wrap items-end justify-between gap-x-6 gap-y-2 border-t border-line pt-6">
                <p className="flex items-baseline gap-3">
                  <span className="figure font-display text-5xl text-ink">{euro.format(product.prix)}</span>
                  {product.prixBarre && (
                    <span className="font-mono text-sm tabular-nums text-slate line-through">
                      <span className="sr-only">au lieu de </span>
                      {euro.format(product.prixBarre)}
                    </span>
                  )}
                </p>
                <p className="font-mono text-xs tabular-nums text-slate">
                  {product.quantite === 0
                    ? "Épuisé"
                    : product.quantite > 1
                      ? `${product.quantite} bouteilles disponibles`
                      : "Dernière bouteille disponible"}
                </p>
              </div>

              {isFeatureEnabled("cart") && <AddToCart product={product} />}

              <p className="mt-4 flex items-center gap-1.5 text-xs text-slate">
                <BadgeCheck className="h-3.5 w-3.5 shrink-0 text-status-good" aria-hidden="true" />
                Vendu et expédié par Prestige Bottles
              </p>

              {product.description && (
                <p className="mt-8 text-[0.9375rem] leading-relaxed text-ink/80">
                  {product.description}
                </p>
              )}

              <section className="mt-10" aria-labelledby="caracteristiques">
                <h2 id="caracteristiques" className="label font-mono text-slate">
                  Caractéristiques
                </h2>
                <dl className="mt-3 divide-y divide-line border-y border-line">
                  {facts.map(([label, value]) => (
                    <div key={label} className="flex items-baseline justify-between gap-6 py-3">
                      <dt className="label font-mono text-slate">{label}</dt>
                      <dd className="text-right text-sm text-ink">{value}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            </div>
          </div>
        </div>

        {similaires.length > 0 && (
          <section className="mt-24 border-t border-line pt-10 lg:mt-32" aria-labelledby="similaires">
            <p className="label font-mono text-slate">Produits similaires</p>
            <h2 id="similaires" className="display font-display mt-4 text-4xl text-ink sm:text-5xl">
              À découvrir <em className="text-slate">aussi</em>
            </h2>
            <ul className="mt-10 grid grid-cols-2 gap-x-4 gap-y-10 sm:gap-x-6 lg:grid-cols-4">
              {similaires.map((similaire) => (
                <li key={similaire.slug}>
                  <ProductCard product={similaire} />
                </li>
              ))}
            </ul>
          </section>
        )}

        <div className="mt-20">
          <AlcoholLegalNotice />
        </div>
      </div>
    </main>
  );
}
