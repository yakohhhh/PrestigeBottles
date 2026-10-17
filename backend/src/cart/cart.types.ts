/** Nombre de références distinctes au panier. */
export const MAX_CART_LINES = 50;

/** Bouteilles par référence ; aligné sur le store client (lib/cart/store.ts). */
export const MAX_LINE_QUANTITY = 99;

export interface CartLine {
  slug: string;
  nom: string;
  millesime: string;
  prix: number;
  quantite: number;
  stockMax: number;
  image?: string;
}

export interface Cart {
  /** Compte propriétaire : le client s'en sert pour repérer un changement de
   *  compte sur le même navigateur. */
  ownerId: string;
  items: CartLine[];
  /** Dernière écriture ; `null` tant que le compte n'a jamais eu de panier. */
  updatedAt: string | null;
}
