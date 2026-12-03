"use client";

import { Truck } from "lucide-react";
import { TVA_RATE, formatEuro, type CartTotals } from "@/lib/cart/pricing";

/** Récapitulatif des montants : sous-total, livraison, total, part de TVA. */
export function CartSummary({ totals }: { totals: CartTotals }) {
  return (
    <div>
      <dl className="space-y-2.5 text-sm">
        <div className="flex justify-between gap-4">
          <dt className="text-slate">
            Sous-total ({totals.articles} bouteille{totals.articles > 1 ? "s" : ""})
          </dt>
          <dd className="text-right tabular-nums text-ink">
            {formatEuro(totals.sousTotal)}
          </dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-slate">Livraison assurée</dt>
          <dd className="text-right tabular-nums text-ink">
            {totals.livraison === 0 ? "Offerte" : formatEuro(totals.livraison)}
          </dd>
        </div>
        <div className="flex items-baseline justify-between gap-4 border-t border-line pt-4">
          <dt className="label font-mono text-ink">Total TTC</dt>
          <dd className="figure font-display text-right text-3xl text-ink">{formatEuro(totals.total)}</dd>
        </div>
        <div className="flex justify-between gap-4 font-mono text-xs tabular-nums text-slate">
          <dt>Dont TVA ({Math.round(TVA_RATE * 100)} %)</dt>
          <dd className="text-right">{formatEuro(totals.tva)}</dd>
        </div>
      </dl>

      {totals.resteAvantLivraisonOfferte > 0 && (
        <p className="mt-4 flex items-start gap-2 border-t border-line pt-3 text-xs leading-relaxed text-slate">
          <Truck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-wine" aria-hidden="true" />
          Plus que {formatEuro(totals.resteAvantLivraisonOfferte)} pour profiter de la
          livraison offerte.
        </p>
      )}
    </div>
  );
}
