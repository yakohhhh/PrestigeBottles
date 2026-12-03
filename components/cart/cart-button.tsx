"use client";

import { motion, useReducedMotion } from "framer-motion";
import { ShoppingBag } from "lucide-react";
import { useCart } from "@/context/cart-context";
import { useCartStore } from "@/lib/cart/store";
import { cn } from "@/lib/utils";

/**
 * Bouton panier du header : ouvre le tiroir et affiche le nombre de
 * bouteilles. Le badge rebondit à chaque ajout.
 */
export function CartButton({ className }: { className?: string }) {
  const { totalArticles, openCart } = useCart();
  const addSignal = useCartStore((state) => state.addSignal);
  const reduceMotion = useReducedMotion();
  const label =
    totalArticles === 0
      ? "Ouvrir le panier, vide"
      : `Ouvrir le panier, ${totalArticles} bouteille${totalArticles > 1 ? "s" : ""}`;

  return (
    <button
      type="button"
      onClick={openCart}
      aria-label={label}
      className={cn(
        "relative flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-ink transition-colors duration-300 hover:text-wine focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-wine",
        className,
      )}
    >
      <ShoppingBag className="h-[18px] w-[18px]" aria-hidden="true" />
      {totalArticles > 0 && (
        <motion.span
          // Nouvelle clé à chaque ajout : le badge rejoue son entrée.
          key={addSignal}
          initial={reduceMotion ? false : { scale: 1.6 }}
          animate={{ scale: 1 }}
          transition={{ type: "spring", stiffness: 500, damping: 15 }}
          aria-hidden="true"
          className="absolute -right-0.5 -top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-wine px-1 font-mono text-[10px] font-medium tabular-nums leading-none text-paper-hi"
        >
          {totalArticles > 99 ? "99+" : totalArticles}
        </motion.span>
      )}
    </button>
  );
}
