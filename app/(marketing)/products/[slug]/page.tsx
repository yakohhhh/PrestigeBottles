import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BadgeCheck, MapPin } from "lucide-react";
import { Breadcrumb } from "@/components/catalog/breadcrumb";
import { ProductGallery } from "@/components/catalog/product-gallery";
import { AddToCart } from "@/components/catalog/add-to-cart";
import { ProductCard } from "@/components/catalog/product-card";
import {
  breadcrumbJsonLd,
  productDescription,
  productJsonLd,
  serializeJsonLd,
} from "@/lib/catalog/structured-data";
import { AlcoholLegalNotice } from "@/components/alcohol-legal-notice";
import {
  getAllProducts,
  getProductBySlug,
  getProductCategory,
  getSimilarProducts,
  type Product,
} from "@/lib/catalog/products";

/**
 * Fiche produit publique (#28).
 *
 * Le catalogue est un ensemble fermé : `dynamicParams = false` renvoie donc
 * un 404 pour tout slug absent de `generateStaticParams`, plutôt que de
 * tenter un rendu à la demande.
 *
 * La page n'est volontairement pas pré-rendue : le layout racine appelle
 * `connection()` pour produire un nonce CSP frais à chaque requête, et une
 * page statique ne peut pas en porter un. `generateStaticParams` reste utile
 * — il ferme la route aux slugs inconnus, et le pré-rendu s'activera sans
 * changement de code le jour où la contrainte CSP évoluera. Détail et
 * mesures dans `docs/security-headers.md`.
 */
export const dynamicParams = false;

export function generateStaticParams() {
  return getAllProducts().map((product) => ({ slug: product.slug }));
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
  const product = getProductBySlug(slug);

  if (!product) {
    return { title: "Bouteille introuvable" };
  }

  const title = `${product.nom} ${product.millesime} — ${product.appellation}`;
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
  cepage: "Cépage",
  contenance: "Contenance",
  degre: "Degré",
  apogee: "Apogée",
  format: "Format",
  conservation: "Conservation",
};

export default async function ProductPage({ params }: PageProps<"/products/[slug]">) {
  const { slug } = await params;
  const product = getProductBySlug(slug);

  if (!product) {
    notFound();
  }

  const similaires = getSimilarProducts(product.slug);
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

      <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
        <Breadcrumb items={breadcrumb} />

        <div className="mt-8 grid gap-10 md:grid-cols-2 lg:gap-14">
          <ProductGallery images={product.images} productName={product.nom} />

          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-wine">
              {product.appellation}
            </p>
            <h1 className="mt-2 text-3xl font-bold text-charcoal sm:text-4xl">
              {product.nom}{" "}
              <span className="text-slate">{product.millesime}</span>
            </h1>

            <p className="mt-3 flex items-center gap-1.5 text-sm text-slate">
              <MapPin className="h-4 w-4 shrink-0" aria-hidden="true" />
              {product.region}
            </p>

            <p className="mt-6 text-3xl font-bold text-charcoal">{euro.format(product.prix)}</p>
            <p className="mt-1 text-sm text-slate">
              {product.quantite > 1
                ? `${product.quantite} bouteilles disponibles`
                : "Dernière bouteille disponible"}
            </p>

            {product.description && (
              <p className="mt-6 text-base leading-relaxed text-charcoal/80">
                {product.description}
              </p>
            )}

            <p className="mt-4 flex items-center gap-1.5 text-sm text-slate">
              <BadgeCheck
                className={product.vendeurVerifie ? "h-4 w-4 shrink-0 text-olive" : "h-4 w-4 shrink-0 text-slate/50"}
                aria-hidden="true"
              />
              Vendu par {product.vendeur}
              {product.vendeurVerifie && " — vendeur vérifié"}
            </p>

            <AddToCart product={product} />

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
