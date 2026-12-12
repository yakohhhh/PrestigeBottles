import Link from "next/link";
import Image from "next/image";
import { canOptimizeImage, regionLabel, type Product } from "@/lib/catalog/products";
import { euroFormatter } from "@/i18n/intl";

/**
 * Carte produit partagée par l'index du catalogue et la section
 * « Produits similaires » de la fiche (#28).
 *
 * Pas de boîte : une planche `paper-deep` cernée d'un filet, puis le texte
 * posé sur la page. Au survol, le filet passe au vin et l'image avance.
 */

// Pas `components/dashboard/format` : la carte est aussi rendue côté client
// (galerie produit) et n'embarque pas le catalogue de messages (#202).
const euro = euroFormatter("fr");

/** Deux par ligne sur téléphone, trois ou quatre ensuite. */
const CARD_SIZES = "(max-width: 1023px) 50vw, 320px";

/** Visuel neutre quand la référence n'a pas encore de photo : silhouette au trait. */
export function BottlePlaceholder({ label }: { label: string }) {
  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-4 bg-paper-deep">
      <svg
        viewBox="0 0 40 120"
        className="h-2/5 max-h-40 w-auto text-ink/25"
        fill="none"
        stroke="currentColor"
        strokeWidth="1"
        aria-hidden="true"
      >
        <path d="M15.5 2.5h9v25c0 7 8 11 8 24v62a4 4 0 0 1-4 4h-17a4 4 0 0 1-4-4v-62c0-13 8-17 8-24z" />
        <path d="M15.5 11.5h9M7.5 66.5h25M7.5 92.5h25" />
      </svg>
      <span className="label font-mono text-slate">{label}</span>
    </div>
  );
}

export function ProductCard({ product }: { product: Product }) {
  const cover = product.images[0];
  const epuise = product.quantite === 0;

  return (
    <Link
      href={`/products/${product.slug}`}
      className="group flex h-full flex-col rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-wine"
    >
      <div className="relative aspect-4/5 w-full overflow-hidden rounded-md border border-line bg-paper-deep transition-colors duration-[350ms] ease-out-strong group-hover:border-wine">
        {cover ? (
          <Image
            src={cover.src}
            /* Le libellé du lien porte déjà le nom : alt vide pour éviter
               que le lecteur d'écran annonce la bouteille deux fois. */
            alt=""
            fill
            sizes={CARD_SIZES}
            unoptimized={!canOptimizeImage(cover.src)}
            className="object-cover transition-transform duration-700 ease-out-strong group-hover:scale-[1.04] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
          />
        ) : (
          <BottlePlaceholder label="Photo à venir" />
        )}
        {epuise && (
          <span className="label font-mono absolute left-3 top-3 rounded-full border border-line bg-paper-hi px-2.5 py-1 text-ink">
            Épuisé
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col pt-4">
        <p className="label font-mono text-slate">
          {regionLabel(product.region)}
          <span className="hidden sm:inline"> · {product.type}</span>
        </p>
        <h3 className="mt-2 font-display text-lg leading-[1.15] tracking-[-0.015em] text-ink transition-colors duration-[350ms] group-hover:text-wine sm:text-[1.375rem]">
          {product.nom} <span className="whitespace-nowrap italic text-slate">{product.millesime}</span>
        </h3>
        {product.producteur !== product.nom && (
          <p className="mt-1 text-sm text-slate">{product.producteur}</p>
        )}
        <p className="mt-auto flex items-baseline justify-between gap-3 pt-4">
          <span className="figure font-display text-2xl text-ink">{euro.format(product.prix)}</span>
          {product.prixBarre && (
            <span className="font-mono text-xs tabular-nums text-slate line-through">
              <span className="sr-only">au lieu de </span>
              {euro.format(product.prixBarre)}
            </span>
          )}
        </p>
      </div>
    </Link>
  );
}
