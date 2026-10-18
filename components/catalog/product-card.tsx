import Link from "next/link";
import Image from "next/image";
import { Wine } from "lucide-react";
import { canOptimizeImage, regionLabel, type Product } from "@/lib/catalog/products";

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

/** Visuel neutre quand la référence n'a pas encore de photo. */
export function BottlePlaceholder({ label }: { label: string }) {
  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-linear-to-b from-wine/10 via-wine/5 to-surface-bg">
      <Wine className="h-12 w-12 text-wine/40" aria-hidden="true" />
      <span className="text-[11px] font-medium uppercase tracking-wider text-slate/70">{label}</span>
    </div>
  );
}

export function ProductCard({ product }: { product: Product }) {
  const cover = product.images[0];

  return (
    <Link
      href={`/products/${product.slug}`}
      className="group flex h-full flex-col overflow-hidden rounded-2xl border border-surface-border bg-surface-card transition-shadow hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-wine"
    >
      <div className="relative aspect-4/3 w-full overflow-hidden bg-surface-bg">
        {cover ? (
          <Image
            src={cover.src}
            /* Le libellé du lien porte déjà le nom : alt vide pour éviter
               que le lecteur d'écran annonce la bouteille deux fois. */
            alt=""
            fill
            sizes={CARD_SIZES}
            unoptimized={!canOptimizeImage(cover.src)}
            className="object-cover transition-transform duration-300 group-hover:scale-105"
          />
        ) : (
          <BottlePlaceholder label={product.type} />
        )}
        {product.quantite === 0 && (
          <span className="absolute left-3 top-3 rounded-full bg-charcoal/80 px-2.5 py-1 text-xs font-medium text-white backdrop-blur">
            Épuisé
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col p-5">
        <p className="text-xs font-semibold uppercase tracking-wider text-wine">
          {product.producteur}
        </p>
        <h3 className="mt-1.5 text-lg font-semibold text-charcoal">
          {product.nom} <span className="text-slate">{product.millesime}</span>
        </h3>
        <p className="mt-1 text-sm text-slate">
          {product.type} · {regionLabel(product.region)}
        </p>
        <p className="mt-auto flex items-baseline gap-2 pt-4">
          <span className="text-xl font-bold text-charcoal">{euro.format(product.prix)}</span>
          {product.prixBarre && (
            <span className="text-sm text-slate line-through">
              <span className="sr-only">au lieu de </span>
              {euro.format(product.prixBarre)}
            </span>
          )}
        </p>
      </div>
    </Link>
  );
}
