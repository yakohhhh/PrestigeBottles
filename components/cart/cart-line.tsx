"use client";

import Image from "next/image";
import Link from "next/link";
import { Minus, Plus, Trash2 } from "lucide-react";
import { useCart, type CartItem } from "@/context/cart-context";
import { formatEuro } from "@/lib/cart/pricing";
import { cn } from "@/lib/utils";

/**
 * Une ligne du panier : visuel, libellé, quantité modifiable, retrait.
 * Partagée par le tiroir et la page /cart ; `compact` réduit les marges du
 * tiroir.
 */
export function CartLine({
  item,
  compact = false,
  onNavigate,
}: {
  item: CartItem;
  compact?: boolean;
  /** Appelé quand on suit le lien de la fiche (pour fermer le tiroir). */
  onNavigate?: () => void;
}) {
  const { setQuantite, removeItem } = useCart();
  const label = `${item.nom} ${item.millesime}`;
  const auMaximum = item.quantite >= item.stockMax;

  return (
    <li className={cn("flex", compact ? "gap-4 py-5" : "gap-4 py-6 sm:gap-6")}>
      <Link
        href={`/products/${item.slug}`}
        onClick={onNavigate}
        className={cn(
          "relative shrink-0 overflow-hidden rounded-md border border-line bg-paper-deep",
          compact ? "h-20 w-16" : "h-28 w-[5.5rem] sm:h-32 sm:w-24",
        )}
        tabIndex={-1}
        aria-hidden="true"
      >
        {item.image && (
          <Image src={item.image} alt="" fill sizes="96px" className="object-cover" />
        )}
      </Link>

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <Link
              href={`/products/${item.slug}`}
              onClick={onNavigate}
              className={cn(
                "block truncate font-display leading-tight tracking-[-0.015em] text-ink transition-colors duration-300 hover:text-wine",
                compact ? "text-lg" : "text-xl sm:text-2xl",
              )}
            >
              {item.nom}
            </Link>
            <p className="mt-1.5 font-mono text-xs tabular-nums text-slate">
              {item.millesime} · {formatEuro(item.prix)} l&apos;unité
            </p>
          </div>
          <p className="shrink-0 pt-0.5 text-right text-sm font-medium tabular-nums text-ink">
            {formatEuro(item.prix * item.quantite)}
          </p>
        </div>

        <div className="mt-auto flex items-center justify-between gap-3 pt-3">
          <div className="flex h-9 items-center rounded-md border border-line bg-paper-hi">
            <button
              type="button"
              onClick={() => setQuantite(item.slug, item.quantite - 1)}
              disabled={item.quantite <= 1}
              aria-label={`Diminuer la quantité de ${label}`}
              className="flex h-full w-9 items-center justify-center rounded-l-md text-ink transition-colors duration-300 hover:text-wine disabled:cursor-not-allowed disabled:opacity-35"
            >
              <Minus className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <output
              aria-live="polite"
              aria-label={`Quantité de ${label}`}
              className="w-8 text-center font-mono text-sm tabular-nums text-ink"
            >
              {item.quantite}
            </output>
            <button
              type="button"
              onClick={() => setQuantite(item.slug, item.quantite + 1)}
              disabled={auMaximum}
              aria-label={`Augmenter la quantité de ${label}`}
              className="flex h-full w-9 items-center justify-center rounded-r-md text-ink transition-colors duration-300 hover:text-wine disabled:cursor-not-allowed disabled:opacity-35"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => removeItem(item.slug)}
            aria-label={`Retirer ${label} du panier`}
            className="label font-mono flex min-h-9 items-center gap-1.5 rounded-md px-1 text-slate transition-colors duration-300 hover:text-wine"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            {!compact && "Retirer"}
          </button>
        </div>

        {auMaximum && (
          <p className="mt-2.5 text-xs text-slate">
            Stock maximal atteint pour cette annonce.
          </p>
        )}
      </div>
    </li>
  );
}
