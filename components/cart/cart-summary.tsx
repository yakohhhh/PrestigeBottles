"use client";

import { Truck } from "lucide-react";
import { TVA_RATE, formatEuro, type CartTotals } from "@/lib/cart/pricing";

/** Récapitulatif des montants : sous-total, livraison, total, part de TVA. */
export function CartSummary({ totals }: { totals: CartTotals }) {
  return (
    <div>
      <dl className="space-y-2 text-sm">
        <div className="flex justify-between gap-4">
          <dt className="text-slate">
            Sous-total ({totals.articles} bouteille{totals.articles > 1 ? "s" : ""})
          </dt>
          <dd className="font-medium tabular-nums text-charcoal">
            {formatEuro(totals.sousTotal)}
          </dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-slate">Livraison assurée</dt>
          <dd className="font-medium tabular-nums text-charcoal">
            {totals.livraison === 0 ? "Offerte" : formatEuro(totals.livraison)}
          </dd>
        </div>
        <div className="flex justify-between gap-4 border-t border-surface-border pt-3 text-base">
          <dt className="font-semibold text-charcoal">Total TTC</dt>
          <dd className="font-bold tabular-nums text-charcoal">{formatEuro(totals.total)}</dd>
        </div>
        <div className="flex justify-between gap-4 text-xs">
          <dt className="text-slate">Dont TVA ({Math.round(TVA_RATE * 100)} %)</dt>
          <dd className="tabular-nums text-slate">{formatEuro(totals.tva)}</dd>
        </div>
      </dl>

      {totals.resteAvantLivraisonOfferte > 0 && (
        <p className="mt-4 flex items-start gap-2 rounded-lg bg-wine/5 px-3 py-2 text-xs text-wine">
          <Truck className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          Plus que {formatEuro(totals.resteAvantLivraisonOfferte)} pour profiter de la
          livraison offerte.
        </p>
      )}
    </div>
  );
}
