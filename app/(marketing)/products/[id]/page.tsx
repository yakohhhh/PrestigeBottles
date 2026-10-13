import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Droplets, Shield, TrendingUp, Wine } from "lucide-react";

import { AlcoholLegalNotice } from "@/components/alcohol-legal-notice";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  FEATURED_PRODUCTS,
  getFeaturedProduct,
} from "@/lib/product-catalog";
import {
  buildProductJsonLd,
  buildProductMetadata,
  serializeJsonLd,
} from "@/lib/seo";

type ProductPageProps = {
  params: Promise<{ id: string }>;
};

export function generateStaticParams() {
  return FEATURED_PRODUCTS.map(({ id }) => ({ id }));
}

export async function generateMetadata({
  params,
}: ProductPageProps): Promise<Metadata> {
  const product = getFeaturedProduct((await params).id);

  if (!product) {
    return {
      title: "Bouteille introuvable",
      robots: { index: false, follow: false },
    };
  }

  return buildProductMetadata(product);
}

export default async function ProductPage({ params }: ProductPageProps) {
  const product = getFeaturedProduct((await params).id);
  if (!product) notFound();

  const jsonLd = buildProductJsonLd(product);

  return (
    <main className="min-h-screen bg-surface-bg px-4 pb-16 pt-28 sm:px-6">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
      />

      <div className="mx-auto max-w-5xl space-y-6">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-sm text-slate transition-colors hover:text-wine"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Retour à l&apos;accueil
        </Link>

        <section className="grid gap-6 md:grid-cols-[14rem_1fr]">
          <div className="flex min-h-72 items-center justify-center rounded-2xl border border-surface-border bg-linear-to-b from-wine/5 to-wine/10">
            <Wine className="size-24 text-wine/60" aria-hidden="true" />
          </div>

          <div className="space-y-5">
            <div>
              <Badge className="mb-3 border-wine/15 bg-wine/5 text-wine">
                {product.appellation}
              </Badge>
              <h1 className="text-3xl font-semibold tracking-tight text-charcoal sm:text-4xl">
                {product.name} {product.millesime}
              </h1>
              <p className="mt-3 max-w-2xl text-slate">{product.description}</p>
            </div>

            <Card className="grid gap-5 border-surface-border bg-white p-5 sm:grid-cols-3">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-slate">
                  Estimation indicative
                </p>
                <p className="mt-2 text-3xl font-bold text-charcoal">
                  {product.valeur.toLocaleString("fr-FR")} €
                </p>
              </div>
              <div>
                <p className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-slate">
                  <Shield className="size-4 text-wine" aria-hidden="true" />
                  Confiance
                </p>
                <p className="mt-2 text-2xl font-bold text-charcoal">
                  {product.scoreConfiance}/100
                </p>
              </div>
              <div>
                <p className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-slate">
                  <Droplets className="size-4 text-gold" aria-hidden="true" />
                  Liquidité
                </p>
                <p className="mt-2 text-2xl font-bold text-charcoal">
                  {product.scoreLiquidite}/100
                </p>
              </div>
            </Card>

            <div className="flex flex-wrap gap-3">
              <Button variant="wine" asChild>
                <Link href="/register">
                  <TrendingUp className="size-4" aria-hidden="true" />
                  Valoriser ma cave
                </Link>
              </Button>
              <Button variant="outline" asChild>
                <Link href="/login">Accéder à mon espace</Link>
              </Button>
            </div>
          </div>
        </section>

        <AlcoholLegalNotice />
      </div>
    </main>
  );
}
