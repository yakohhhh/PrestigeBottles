"use client";

import Link from "next/link";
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
      <div className="mt-10 grid gap-10 lg:grid-cols-[1fr_22rem] lg:gap-14" aria-busy="true">
        <Skeleton className="h-64" />
        <Skeleton className="h-64" />
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="mt-10 flex flex-col items-start gap-8 border-y border-line py-16 sm:py-24">
        <div>
          <p className="label font-mono text-slate">0 bouteille</p>
          <p className="mt-4 font-display text-3xl leading-[1.05] tracking-[-0.025em] text-ink sm:text-4xl">
            Votre panier est vide
          </p>
          <p className="mt-3 text-sm text-slate">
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
    <div className="mt-10 grid items-start gap-10 lg:grid-cols-[1fr_22rem] lg:gap-14">
      <section
        aria-label="Bouteilles du panier"
        className="border-t border-line"
      >
        <ul className="divide-y divide-line">
          {items.map((item) => (
            <CartLine key={item.slug} item={item} />
          ))}
        </ul>
        <div className="label font-mono flex items-center justify-between gap-4 border-t border-line py-4">
          <Link
            href="/products"
            className="inline-flex min-h-9 items-center text-wine underline-offset-4 hover:underline"
          >
            Continuer mes achats
          </Link>
          <button
            type="button"
            onClick={clear}
            className="label font-mono min-h-9 text-slate transition-colors duration-300 hover:text-wine"
          >
            Vider le panier
          </button>
        </div>
      </section>

      <aside
        aria-label="Récapitulatif de la commande"
        className="rounded-md border border-line bg-paper-hi p-6 lg:sticky lg:top-28"
      >
        <h2 className="label font-mono mb-5 text-slate">Récapitulatif</h2>
        <CartSummary totals={totals} />
        <Button variant="wine" size="lg" className="mt-6 w-full" asChild>
          <Link href="/dashboard/checkout">Passer commande</Link>
        </Button>
      </aside>
    </div>
  );
}
