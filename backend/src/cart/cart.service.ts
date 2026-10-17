import { Injectable } from '@nestjs/common';
import { Cart, CartLine, MAX_CART_LINES, MAX_LINE_QUANTITY } from './cart.types';

interface StoredCart {
  items: CartLine[];
  updatedAt: string;
}

function clamp(quantite: number, stockMax: number): number {
  return Math.max(0, Math.min(quantite, stockMax, MAX_LINE_QUANTITY));
}

function copyLine(line: CartLine, quantite: number): CartLine {
  return {
    slug: line.slug,
    nom: line.nom,
    millesime: line.millesime,
    prix: line.prix,
    quantite,
    stockMax: line.stockMax,
    ...(line.image ? { image: line.image } : {}),
  };
}

/**
 * Panier des utilisateurs connectés (#29).
 *
 * Comme la cave (BottlesService), l'état vit en mémoire, par compte : il
 * survit à la déconnexion et suit l'utilisateur d'un navigateur à l'autre,
 * mais pas au redémarrage du processus. Le brancher sur une base ne change
 * pas le contrat de l'API.
 */
@Injectable()
export class CartService {
  private readonly carts = new Map<string, StoredCart>();

  getCart(ownerId: string): Cart {
    const stored = this.carts.get(ownerId);
    return {
      ownerId,
      items: stored?.items.map((line) => ({ ...line })) ?? [],
      updatedAt: stored?.updatedAt ?? null,
    };
  }

  /** Remplace le panier : le client envoie son état complet après chaque
   *  modification, ce qui rend l'écriture idempotente. */
  replaceCart(ownerId: string, items: CartLine[]): Cart {
    return this.save(ownerId, this.normalize(items));
  }

  /**
   * Fusionne le panier d'un visiteur dans celui du compte, à la connexion.
   *
   * Une référence présente des deux côtés voit ses quantités additionnées,
   * dans la limite du stock. Les instantanés (prix, stock, visuel) du
   * visiteur l'emportent : ils viennent d'être pris sur la fiche.
   */
  mergeCart(ownerId: string, guestItems: CartLine[]): Cart {
    const merged = new Map<string, CartLine>();
    for (const line of this.carts.get(ownerId)?.items ?? []) merged.set(line.slug, line);
    for (const line of this.normalize(guestItems)) {
      const existing = merged.get(line.slug);
      merged.set(
        line.slug,
        copyLine(line, clamp((existing?.quantite ?? 0) + line.quantite, line.stockMax)),
      );
    }
    return this.save(ownerId, [...merged.values()].slice(0, MAX_CART_LINES));
  }

  /** Doublons fusionnés, quantités bornées par le stock, lignes vides retirées. */
  private normalize(items: CartLine[]): CartLine[] {
    const bySlug = new Map<string, CartLine>();
    for (const line of items) {
      const existing = bySlug.get(line.slug);
      bySlug.set(line.slug, copyLine(line, clamp((existing?.quantite ?? 0) + line.quantite, line.stockMax)));
    }
    return [...bySlug.values()].filter((line) => line.quantite > 0);
  }

  private save(ownerId: string, items: CartLine[]): Cart {
    const updatedAt = new Date().toISOString();
    this.carts.set(ownerId, { items, updatedAt });
    return { ownerId, items: items.map((line) => ({ ...line })), updatedAt };
  }
}
