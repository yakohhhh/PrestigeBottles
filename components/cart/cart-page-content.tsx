"use client";

import Link from "next/link";
import { ShoppingBag } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useCart } from "@/context/cart-context";
import { CartLine } from "./cart-line";
import { CartSummary } from "./cart-summary";

export function CartPageContent() {
  const { items, totals, hydrated, clear } = useCart();

  // Avant la relecture de localStorage, le panier est vide par défaut :
  // afficher « panier vide » serait faux pendant un instant.
  if (!hydrated) {
    return (
      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_22rem]" aria-busy="true">
        <Skeleton className="h-64 rounded-2xl" />
        <Skeleton className="h-64 rounded-2xl" />
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="mt-8 flex flex-col items-center gap-4 rounded-2xl border border-surface-border bg-surface-card px-6 py-16 text-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-full bg-wine/10 text-wine">
          <ShoppingBag className="h-6 w-6" aria-hidden="true" />
        </div>
        <div>
          <p className="text-lg font-semibold text-charcoal">Votre panier est vide</p>
          <p className="mt-1 text-sm text-slate">
            Parcourez le catalogue pour y ajouter vos bouteilles.
          </p>
        </div>
        <Button variant="wine" asChild>
          <Link href="/products">Découvrir le catalogue</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="mt-8 grid items-start gap-8 lg:grid-cols-[1fr_22rem]">
      <section
        aria-label="Bouteilles du panier"
        className="rounded-2xl border border-surface-border bg-surface-card px-6"
      >
        <ul className="divide-y divide-surface-border">
          {items.map((item) => (
            <CartLine key={item.slug} item={item} />
          ))}
        </ul>
        <div className="flex justify-between border-t border-surface-border py-4">
          <Link href="/products" className="text-sm font-medium text-wine hover:underline">
            Continuer mes achats
          </Link>
          <button
            type="button"
            onClick={clear}
            className="text-sm text-slate transition-colors hover:text-wine"
          >
            Vider le panier
          </button>
        </div>
      </section>

      <aside
        aria-label="Récapitulatif de la commande"
        className="rounded-2xl border border-surface-border bg-surface-card p-6 lg:sticky lg:top-28"
      >
        <h2 className="mb-4 text-lg font-semibold text-charcoal">Récapitulatif</h2>
        <CartSummary totals={totals} />
        <Button variant="wine" size="lg" className="mt-6 w-full" asChild>
          <Link href="/dashboard/checkout">Passer commande</Link>
        </Button>
      </aside>
    </div>
  );
}
