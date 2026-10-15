"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import type { Product } from "@/lib/catalog/products";

/**
 * Panier — implémentation minimale posée par #28.
 *
 * La fiche produit a besoin d'un `addItem` fonctionnel ; le panier complet
 * (page /cart, checkout, livraison) relève de #29. Cette interface est le
 * contrat entre les deux : #29 peut réécrire l'intérieur — passer par le
 * backend, gérer les stocks côté serveur — sans toucher à la fiche produit,
 * tant que la signature de `useCart()` est préservée.
 *
 * L'état vit côté client, dans localStorage. Ce n'est pas un panier
 * persistant multi-appareils ; ça ne le sera qu'avec un endpoint dédié.
 */

export interface CartItem {
  slug: string;
  nom: string;
  millesime: string;
  prix: number;
  quantite: number;
  /** Plafond repris du stock de l'annonce au moment de l'ajout. */
  stockMax: number;
  image?: string;
}

export interface CartContextValue {
  items: CartItem[];
  /** Nombre total de bouteilles, toutes références confondues. */
  totalArticles: number;
  totalPrix: number;
  addItem: (product: Product, quantite?: number) => void;
  removeItem: (slug: string) => void;
  setQuantite: (slug: string, quantite: number) => void;
  clear: () => void;
}

const CartContext = createContext<CartContextValue>({
  items: [],
  totalArticles: 0,
  totalPrix: 0,
  addItem: () => {},
  removeItem: () => {},
  setQuantite: () => {},
  clear: () => {},
});

const STORAGE_KEY = "prestige-bottles-cart";

/** localStorage peut lever (navigation privée, stockage désactivé) : un
 *  panier n'est pas une raison de faire tomber toute la page. */
function readStoredCart(): CartItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is CartItem =>
        typeof item === "object" &&
        item !== null &&
        typeof (item as CartItem).slug === "string" &&
        typeof (item as CartItem).quantite === "number" &&
        typeof (item as CartItem).prix === "number",
    );
  } catch {
    return [];
  }
}

function writeStoredCart(items: CartItem[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Quota dépassé ou stockage indisponible : le panier reste en mémoire.
  }
}

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [hydrated, setHydrated] = useState(false);

  // Le serveur rend toujours un panier vide : lire localStorage pendant le
  // rendu provoquerait une divergence d'hydratation.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- hydratation ponctuelle depuis le stockage persistant
    setItems(readStoredCart());
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    writeStoredCart(items);
  }, [items, hydrated]);

  const addItem = (product: Product, quantite = 1) => {
    setItems((current) => {
      const existing = current.find((item) => item.slug === product.slug);
      if (existing) {
        return current.map((item) =>
          item.slug === product.slug
            ? { ...item, quantite: Math.min(item.quantite + quantite, product.quantite) }
            : item,
        );
      }

      return [
        ...current,
        {
          slug: product.slug,
          nom: product.nom,
          millesime: product.millesime,
          prix: product.prix,
          quantite: Math.min(quantite, product.quantite),
          stockMax: product.quantite,
          image: product.images[0]?.src,
        },
      ];
    });
  };

  const removeItem = (slug: string) => {
    setItems((current) => current.filter((item) => item.slug !== slug));
  };

  const setQuantite = (slug: string, quantite: number) => {
    setItems((current) =>
      quantite <= 0
        ? current.filter((item) => item.slug !== slug)
        : current.map((item) =>
            item.slug === slug
              ? { ...item, quantite: Math.min(quantite, item.stockMax) }
              : item,
          ),
    );
  };

  const clear = () => setItems([]);

  const totalArticles = items.reduce((sum, item) => sum + item.quantite, 0);
  const totalPrix = items.reduce((sum, item) => sum + item.quantite * item.prix, 0);

  return (
    <CartContext.Provider
      value={{ items, totalArticles, totalPrix, addItem, removeItem, setQuantite, clear }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  return useContext(CartContext);
}
