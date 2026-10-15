"use client";

import React, { useEffect, useMemo } from "react";
import { computeCartTotals, type CartTotals } from "@/lib/cart/pricing";
import { CART_STORAGE_KEY, useCartStore, type CartItem } from "@/lib/cart/store";
import type { Product } from "@/lib/catalog/products";

/**
 * Panier (#29).
 *
 * L'état vit dans le store Zustand `lib/cart/store.ts`. Ce module garde le
 * contrat `useCart()` posé par la fiche produit (#28) : les composants qui le
 * consomment n'ont pas à connaître le store.
 */

export type { CartItem };

export interface CartContextValue {
  items: CartItem[];
  /** Nombre total de bouteilles, toutes références confondues. */
  totalArticles: number;
  /** Sous-total TTC des lignes, hors livraison. */
  totalPrix: number;
  totals: CartTotals;
  /** Faux tant que le panier enregistré n'a pas été relu. */
  hydrated: boolean;
  addItem: (product: Product, quantite?: number) => void;
  removeItem: (slug: string) => void;
  setQuantite: (slug: string, quantite: number) => void;
  clear: () => void;
  openCart: () => void;
}

export function CartProvider({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    // Lecture après le montage : le HTML serveur et le premier rendu client
    // montrent tous deux un panier vide, puis le panier enregistré apparaît.
    void useCartStore.persist.rehydrate();

    // Un autre onglet a modifié le panier : on relit pour rester cohérent.
    const onStorage = (event: StorageEvent) => {
      if (event.key === CART_STORAGE_KEY) void useCartStore.persist.rehydrate();
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  return <>{children}</>;
}

export function useCart(): CartContextValue {
  const items = useCartStore((state) => state.items);
  const hydrated = useCartStore((state) => state.hydrated);
  const addItem = useCartStore((state) => state.addItem);
  const removeItem = useCartStore((state) => state.removeItem);
  const setQuantite = useCartStore((state) => state.setQuantite);
  const clear = useCartStore((state) => state.clear);
  const setDrawerOpen = useCartStore((state) => state.setDrawerOpen);

  const totals = useMemo(() => computeCartTotals(items), [items]);

  return {
    items,
    totalArticles: totals.articles,
    totalPrix: totals.sousTotal,
    totals,
    hydrated,
    addItem,
    removeItem,
    setQuantite,
    clear,
    openCart: () => setDrawerOpen(true),
  };
}
