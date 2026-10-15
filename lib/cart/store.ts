import { create } from "zustand";
import { createJSONStorage, persist, type StateStorage } from "zustand/middleware";
import type { Product } from "@/lib/catalog/products";

/**
 * Store du panier (#29).
 *
 * Zustand + middleware `persist` : le panier survit aux rechargements et aux
 * sessions dans localStorage, y compris pour un visiteur non connecté. Pour un
 * utilisateur connecté, `CartProvider` le synchronise en plus avec le backend
 * (voir `lib/cart/sync.ts`).
 *
 * Les mutations sont locales et immédiates (mise à jour optimiste) ; l'envoi
 * au serveur suit, sans bloquer l'interface. `dirty` retient qu'une
 * modification n'a pas encore été confirmée par le serveur, y compris après
 * un rechargement.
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

interface CartState {
  items: CartItem[];
  /** Compte auquel le panier appartient ; `null` pour un visiteur. */
  ownerId: string | null;
  /** Modifications locales pas encore enregistrées côté serveur. */
  dirty: boolean;
  /** Vrai une fois localStorage relu : avant, le panier affiché est vide par
   *  défaut, pas parce que l'utilisateur n'a rien ajouté. */
  hydrated: boolean;
  /** Compteur des mutations locales, pour ne pas marquer comme synchronisée
   *  une modification faite pendant qu'une requête était en vol. */
  revision: number;
  drawerOpen: boolean;
  /** Incrémenté à chaque ajout : déclenche l'animation du badge. */
  addSignal: number;

  addItem: (product: Product, quantite?: number) => void;
  removeItem: (slug: string) => void;
  setQuantite: (slug: string, quantite: number) => void;
  clear: () => void;
  setDrawerOpen: (open: boolean) => void;

  /** Remplace le panier par celui d'un compte (chargé ou fusionné). */
  adopt: (items: CartItem[], ownerId: string | null, dirty: boolean) => void;
  /** Le serveur a confirmé l'état de la révision `revision`. */
  markSynced: (revision: number) => void;
}

export const CART_STORAGE_KEY = "prestige-bottles-cart";

/** Plafond par ligne, aligné sur la validation du backend. */
export const MAX_LINE_QUANTITY = 99;

/** localStorage peut lever (navigation privée, quota, stockage désactivé) :
 *  un panier n'est pas une raison de faire tomber toute la page. */
const safeLocalStorage: StateStorage = {
  getItem: (name) => {
    try {
      return localStorage.getItem(name);
    } catch {
      return null;
    }
  },
  setItem: (name, value) => {
    try {
      localStorage.setItem(name, value);
    } catch {
      // Le panier reste en mémoire.
    }
  },
  removeItem: (name) => {
    try {
      localStorage.removeItem(name);
    } catch {
      // Rien à nettoyer.
    }
  },
};

function clampQuantity(quantite: number, stockMax: number): number {
  return Math.max(0, Math.min(Math.floor(quantite), stockMax, MAX_LINE_QUANTITY));
}

/** Même règle que le backend : URL https ou chemin du site, rien d'autre. */
function isSafeImage(src: unknown): src is string {
  // Même règle que le serveur : pas d'antislash, qu'un navigateur lit comme `/`.
  return typeof src === "string" && src.length <= 2048 && /^(https:\/\/[^\s\\]+|\/(?![\/\\])[^\s\\]*)$/.test(src);
}

function isCartItem(value: unknown): value is CartItem {
  if (typeof value !== "object" || value === null) return false;
  const item = value as Record<string, unknown>;
  return (
    typeof item.slug === "string" &&
    item.slug.length > 0 &&
    typeof item.nom === "string" &&
    typeof item.millesime === "string" &&
    typeof item.prix === "number" &&
    Number.isFinite(item.prix) &&
    item.prix >= 0 &&
    typeof item.quantite === "number" &&
    Number.isFinite(item.quantite) &&
    typeof item.stockMax === "number" &&
    Number.isFinite(item.stockMax)
  );
}

/**
 * Écarte les lignes mal formées d'un stockage corrompu ou bricolé, ramène les
 * quantités dans leurs bornes et fusionne les doublons éventuels.
 */
export function sanitizeItems(value: unknown): CartItem[] {
  if (!Array.isArray(value)) return [];
  const bySlug = new Map<string, CartItem>();
  for (const candidate of value) {
    if (!isCartItem(candidate)) continue;
    const stockMax = Math.max(0, Math.floor(candidate.stockMax));
    const existing = bySlug.get(candidate.slug);
    const quantite = clampQuantity(
      (existing?.quantite ?? 0) + candidate.quantite,
      stockMax,
    );
    if (quantite <= 0) continue;
    bySlug.set(candidate.slug, {
      slug: candidate.slug,
      nom: candidate.nom,
      millesime: candidate.millesime,
      prix: candidate.prix,
      quantite,
      stockMax,
      // Un visuel douteux est écarté, pas la ligne.
      ...(isSafeImage(candidate.image) ? { image: candidate.image } : {}),
    });
  }
  return [...bySlug.values()];
}

type PersistedCart = Pick<CartState, "items" | "ownerId" | "dirty">;

export const useCartStore = create<CartState>()(
  persist(
    (set, get) => {
      /** Mutation locale : marque le panier comme à synchroniser. */
      const mutate = (items: CartItem[]) =>
        set((state) => ({ items, dirty: true, revision: state.revision + 1 }));

      return {
        items: [],
        ownerId: null,
        dirty: false,
        hydrated: false,
        revision: 0,
        drawerOpen: false,
        addSignal: 0,

        addItem: (product, quantite = 1) => {
          const current = get().items;
          const existing = current.find((item) => item.slug === product.slug);
          const stockMax = product.quantite;

          if (existing) {
            const next = clampQuantity(existing.quantite + quantite, stockMax);
            if (next === existing.quantite) return;
            mutate(
              current.map((item) =>
                item.slug === product.slug
                  ? { ...item, quantite: next, stockMax, prix: product.prix }
                  : item,
              ),
            );
          } else {
            const next = clampQuantity(quantite, stockMax);
            if (next <= 0) return;
            mutate([
              ...current,
              {
                slug: product.slug,
                nom: product.nom,
                millesime: product.millesime,
                prix: product.prix,
                quantite: next,
                stockMax,
                image: product.images[0]?.src,
              },
            ]);
          }
          set((state) => ({ addSignal: state.addSignal + 1 }));
        },

        removeItem: (slug) => {
          const current = get().items;
          if (!current.some((item) => item.slug === slug)) return;
          mutate(current.filter((item) => item.slug !== slug));
        },

        setQuantite: (slug, quantite) => {
          const current = get().items;
          const existing = current.find((item) => item.slug === slug);
          if (!existing) return;
          const next = clampQuantity(quantite, existing.stockMax);
          if (next === existing.quantite) return;
          mutate(
            next <= 0
              ? current.filter((item) => item.slug !== slug)
              : current.map((item) =>
                  item.slug === slug ? { ...item, quantite: next } : item,
                ),
          );
        },

        clear: () => {
          if (get().items.length === 0) return;
          mutate([]);
        },

        setDrawerOpen: (drawerOpen) => set({ drawerOpen }),

        adopt: (items, ownerId, dirty) =>
          set((state) => ({
            items,
            ownerId,
            dirty,
            revision: state.revision + 1,
          })),

        markSynced: (revision) => {
          if (get().revision === revision) set({ dirty: false });
        },
      };
    },
    {
      name: CART_STORAGE_KEY,
      version: 1,
      storage: createJSONStorage(() => safeLocalStorage),
      // Le serveur rend toujours un panier vide : relire localStorage dès la
      // création du store ferait diverger le premier rendu client du HTML
      // serveur. `CartProvider` déclenche la lecture après le montage.
      skipHydration: true,
      // Appelé aussi quand la lecture échoue (JSON corrompu) : le panier part
      // alors vide, mais il est bien « chargé ».
      onRehydrateStorage: () => () => useCartStore.setState({ hydrated: true }),
      partialize: (state): PersistedCart => ({
        items: state.items,
        ownerId: state.ownerId,
        dirty: state.dirty,
      }),
      merge: (persisted, current) => {
        const stored = (persisted ?? {}) as Partial<Record<keyof PersistedCart, unknown>>;
        return {
          ...current,
          items: sanitizeItems(stored.items),
          ownerId: typeof stored.ownerId === "string" ? stored.ownerId : null,
          dirty: stored.dirty === true,
        };
      },
    },
  ),
);
