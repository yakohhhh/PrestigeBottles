import Link from "next/link";
import Image from "next/image";
import type { Product } from "@/lib/catalog/products";

/**
 * Carte produit partagée par l'index du catalogue et la section
 * « Produits similaires » de la fiche (#28).
 */

const euro = new Intl.NumberFormat("fr-FR", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 0,
});

/** Quatre par ligne au plus (catalogue dès `xl`, similaires dès `lg`). */
const CARD_SIZES = "(max-width: 640px) 100vw, (max-width: 1280px) 50vw, 300px";

export function ProductCard({ product }: { product: Product }) {
  const cover = product.images[0];

  return (
    <Link
      href={`/products/${product.slug}`}
      className="group flex h-full flex-col overflow-hidden rounded-2xl border border-surface-border bg-surface-card transition-shadow hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-wine"
    >
      <div className="relative aspect-4/3 w-full overflow-hidden bg-surface-bg">
        {cover && (
          <Image
            src={cover.src}
            /* Le libellé du lien porte déjà le nom : alt vide pour éviter
               que le lecteur d'écran annonce la bouteille deux fois. */
            alt=""
            fill
            sizes={CARD_SIZES}
            className="object-cover transition-transform duration-300 group-hover:scale-105"
          />
        )}
        {product.badge && (
          <span className="absolute left-3 top-3 rounded-full bg-charcoal/80 px-2.5 py-1 text-xs font-medium text-white backdrop-blur">
            {product.badge}
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col p-5">
        <p className="text-xs font-semibold uppercase tracking-wider text-wine">
          {product.appellation}
        </p>
        <h3 className="mt-1.5 text-lg font-semibold text-charcoal">
          {product.nom} <span className="text-slate">{product.millesime}</span>
        </h3>
        <p className="mt-1 text-sm text-slate">{product.region}</p>
        <p className="mt-auto pt-4 text-xl font-bold text-charcoal">
          {euro.format(product.prix)}
        </p>
      </div>
    </Link>
  );
}
