"use client";

import React, { useEffect, useMemo } from "react";
import { toast } from "sonner";
import { AUTH_CHANGE_EVENT } from "@/lib/auth/auth-events";
import { computeCartTotals, type CartTotals } from "@/lib/cart/pricing";
import { CART_STORAGE_KEY, useCartStore, type CartItem } from "@/lib/cart/store";
import { flushCart, pushCart, syncCart, type SyncOutcome } from "@/lib/cart/sync";
import type { Product } from "@/lib/catalog/products";
import { isFeatureEnabled } from "@/lib/features";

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

/** Délai avant d'envoyer une modification : une rafale de clics sur « + »
 *  part en une seule requête. */
const PUSH_DELAY_MS = 600;

function announce(outcome: SyncOutcome) {
  if (outcome === "merged") {
    toast.success("Votre panier a été rattaché à votre compte", {
      description: "Les bouteilles ajoutées avant la connexion y ont été conservées.",
    });
  }
}

export function CartProvider({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    // Panier gelé (#210) : aucune synchronisation avec l'API, qui répond 404.
    if (!isFeatureEnabled("cart")) return;
    // Lecture après le montage : le HTML serveur et le premier rendu client
    // montrent tous deux un panier vide, puis le panier enregistré apparaît.
    void useCartStore.persist.rehydrate();
    void syncCart().then(announce);

    // Un autre onglet a modifié le panier : on relit pour rester cohérent.
    // C'est cet onglet-là qui informe le serveur.
    const onStorage = (event: StorageEvent) => {
      if (event.key === CART_STORAGE_KEY) void useCartStore.persist.rehydrate();
    };

    // Connexion ou déconnexion sans rechargement de page.
    const onAuthChange = () => {
      void syncCart().then(announce);
    };

    // Mise à jour optimiste : l'interface a déjà changé, le serveur suit.
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unsubscribe = useCartStore.subscribe((state, previous) => {
      if (state.revision === previous.revision || !state.dirty || !state.ownerId) return;
      clearTimeout(timer);
      timer = setTimeout(() => {
        timer = undefined;
        void pushCart();
      }, PUSH_DELAY_MS);
    });

    const onPageHide = () => {
      if (timer === undefined) return;
      clearTimeout(timer);
      timer = undefined;
      flushCart();
    };

    window.addEventListener("storage", onStorage);
    window.addEventListener(AUTH_CHANGE_EVENT, onAuthChange);
    window.addEventListener("pagehide", onPageHide);
    return () => {
      clearTimeout(timer);
      unsubscribe();
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(AUTH_CHANGE_EVENT, onAuthChange);
      window.removeEventListener("pagehide", onPageHide);
    };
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
