import type { Metadata } from "next";
import Link from "next/link";
import { Breadcrumb } from "@/components/catalog/breadcrumb";
import { AlcoholLegalNotice } from "@/components/alcohol-legal-notice";
import { ProductCard } from "@/components/catalog/product-card";
import { getAllProducts, slugify } from "@/lib/catalog/products";

/**
 * Index du catalogue public.
 *
 * Volontairement minimal : il existe pour donner un parent réel à
 * `/products/[slug]` et rendre le fil d'ariane navigable (#28). La page de
 * listing complète — filtres, tri, pagination — relève de l'issue catalogue
 * dédiée et remplacera ce fichier.
 */

/** Canonique fixée sur `/products` : les variantes `?region=` listent le
 *  même catalogue et ne doivent pas être indexées séparément. */
export const metadata: Metadata = {
  title: "Catalogue — bouteilles de prestige en vente",
  description:
    "Grands crus et spiritueux de prestige à la vente : Bordeaux, Bourgogne, Champagne, Rhône. Provenance vérifiée et valorisation documentée.",
  alternates: { canonical: "/products" },
};

export default async function ProductsPage({ searchParams }: PageProps<"/products">) {
  const { region } = await searchParams;
  const selected = typeof region === "string" ? region : undefined;

  const products = getAllProducts().filter(
    (product) => !selected || slugify(product.region) === selected,
  );

  const regions = [...new Set(getAllProducts().map((product) => product.region))];

  return (
    <main className="min-h-screen bg-surface-bg pb-20 pt-28">
      <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
        <Breadcrumb items={[{ label: "Accueil", href: "/" }, { label: "Catalogue" }]} />

        <h1 className="mt-6 text-3xl font-bold text-charcoal sm:text-4xl">Catalogue</h1>
        <p className="mt-2 text-slate">
          {products.length} bouteille{products.length > 1 ? "s" : ""} en vente
        </p>

        <nav aria-label="Filtrer par région" className="mt-6 flex flex-wrap gap-2">
          <Link
            href="/products"
            className={`inline-flex min-h-11 items-center rounded-full border px-4 text-sm transition-colors ${
              selected
                ? "border-surface-border text-slate hover:border-wine hover:text-wine"
                : "border-wine bg-wine text-white"
            }`}
          >
            Toutes
          </Link>
          {regions.map((item) => {
            const isActive = selected === slugify(item);
            return (
              <Link
                key={item}
                href={`/products?region=${slugify(item)}`}
                className={`inline-flex min-h-11 items-center rounded-full border px-4 text-sm transition-colors ${
                  isActive
                    ? "border-wine bg-wine text-white"
                    : "border-surface-border text-slate hover:border-wine hover:text-wine"
                }`}
              >
                {item}
              </Link>
            );
          })}
        </nav>

        <ul className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {products.map((product) => (
            <li key={product.slug}>
              <ProductCard product={product} />
            </li>
          ))}
        </ul>

        <div className="mt-16">
          <AlcoholLegalNotice />
        </div>
      </div>
    </main>
  );
}
