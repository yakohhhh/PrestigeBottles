"use client";

import { useRef } from "react";
import Link from "next/link";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useCart } from "@/context/cart-context";
import { useCartStore } from "@/lib/cart/store";
import { CartLine } from "./cart-line";
import { CartSummary } from "./cart-summary";

/**
 * Tiroir panier, ouvert depuis le badge du header ou après un ajout.
 * Monté une fois dans le layout racine : son état d'ouverture vit dans le
 * store, pour que n'importe quel composant puisse l'ouvrir.
 */
export function CartDrawer() {
  const open = useCartStore((state) => state.drawerOpen);
  const setOpen = useCartStore((state) => state.setDrawerOpen);
  const { items, totals } = useCart();
  const close = () => setOpen(false);
  // Ouvert par le badge du header ou un toast, pas par un Dialog.Trigger :
  // Radix ne saurait pas où rendre le focus à la fermeture.
  const returnFocus = useRef<HTMLElement | null>(null);

  return (
    <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-[60] bg-night/50 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <DialogPrimitive.Content
          onOpenAutoFocus={() => {
            returnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
          }}
          onCloseAutoFocus={(event) => {
            const target = returnFocus.current;
            returnFocus.current = null;
            if (target?.isConnected) {
              event.preventDefault();
              target.focus();
            }
          }}
          className="fixed inset-y-0 right-0 z-[60] flex w-full max-w-md flex-col border-l border-line bg-paper shadow-2xl duration-300 ease-out data-[state=closed]:animate-out data-[state=closed]:slide-out-to-right data-[state=open]:animate-in data-[state=open]:slide-in-from-right motion-reduce:animate-none"
        >
          <header className="flex items-center justify-between border-b border-line px-6 py-5">
            <DialogPrimitive.Title className="flex items-baseline gap-3 font-display text-2xl tracking-[-0.02em] text-ink">
              Votre panier
              {totals.articles > 0 && (
                <span className="font-mono text-xs tracking-normal tabular-nums text-slate">
                  {totals.articles} bouteille{totals.articles > 1 ? "s" : ""}
                </span>
              )}
            </DialogPrimitive.Title>
            <DialogPrimitive.Close
              aria-label="Fermer le panier"
              className="rounded-md p-2 text-slate transition-colors duration-300 hover:text-wine focus-visible:outline-2 focus-visible:outline-wine"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </DialogPrimitive.Close>
          </header>
          <DialogPrimitive.Description className="sr-only">
            Bouteilles sélectionnées, quantités et montant de la commande.
          </DialogPrimitive.Description>

          {items.length === 0 ? (
            <div className="flex flex-1 flex-col items-start justify-center gap-6 px-6">
              <div>
                <p className="label font-mono text-slate">0 bouteille</p>
                <p className="mt-3 font-display text-3xl leading-[1.05] tracking-[-0.025em] text-ink">
                  Votre panier est vide
                </p>
                <p className="mt-2 text-sm text-slate">
                  Parcourez le catalogue pour y ajouter vos bouteilles.
                </p>
              </div>
              <Button variant="wine" asChild>
                <Link href="/products" onClick={close}>
                  Découvrir le catalogue
                </Link>
              </Button>
            </div>
          ) : (
            <>
              <ul className="flex-1 divide-y divide-line overflow-y-auto px-6">
                {items.map((item) => (
                  <CartLine key={item.slug} item={item} compact onNavigate={close} />
                ))}
              </ul>

              <footer className="border-t border-line bg-paper-hi px-6 py-5">
                <CartSummary totals={totals} />
                <div className="mt-5 grid gap-2">
                  <Button variant="wine" size="lg" asChild>
                    <Link href="/dashboard/checkout" onClick={close}>
                      Passer commande
                    </Link>
                  </Button>
                  <Button variant="outline" asChild>
                    <Link href="/cart" onClick={close}>
                      Voir le panier
                    </Link>
                  </Button>
                </div>
              </footer>
            </>
          )}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
