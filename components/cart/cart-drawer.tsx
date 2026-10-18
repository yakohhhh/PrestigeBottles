"use client";

import { useRef } from "react";
import Link from "next/link";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { ShoppingBag, X } from "lucide-react";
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
        <DialogPrimitive.Overlay className="fixed inset-0 z-[60] bg-charcoal/40 backdrop-blur-[2px] data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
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
          className="fixed inset-y-0 right-0 z-[60] flex w-full max-w-md flex-col bg-surface-card shadow-2xl duration-300 ease-out data-[state=closed]:animate-out data-[state=closed]:slide-out-to-right data-[state=open]:animate-in data-[state=open]:slide-in-from-right motion-reduce:animate-none"
        >
          <header className="flex items-center justify-between border-b border-surface-border px-6 py-5">
            <DialogPrimitive.Title className="text-lg font-semibold text-charcoal">
              Votre panier
              {totals.articles > 0 && (
                <span className="ml-2 text-sm font-normal text-slate">
                  {totals.articles} bouteille{totals.articles > 1 ? "s" : ""}
                </span>
              )}
            </DialogPrimitive.Title>
            <DialogPrimitive.Close
              aria-label="Fermer le panier"
              className="rounded-full p-2 text-slate transition-colors hover:bg-surface-bg hover:text-charcoal"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </DialogPrimitive.Close>
          </header>
          <DialogPrimitive.Description className="sr-only">
            Bouteilles sélectionnées, quantités et montant de la commande.
          </DialogPrimitive.Description>

          {items.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-full bg-wine/10 text-wine">
                <ShoppingBag className="h-6 w-6" aria-hidden="true" />
              </div>
              <div>
                <p className="font-semibold text-charcoal">Votre panier est vide</p>
                <p className="mt-1 text-sm text-slate">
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
              <ul className="flex-1 divide-y divide-surface-border overflow-y-auto px-6">
                {items.map((item) => (
                  <CartLine key={item.slug} item={item} compact onNavigate={close} />
                ))}
              </ul>

              <footer className="border-t border-surface-border bg-surface-bg px-6 py-5">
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
