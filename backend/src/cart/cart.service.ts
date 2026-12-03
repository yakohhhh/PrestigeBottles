import { Inject, Injectable, Optional } from '@nestjs/common';
import { CART_REPOSITORY, CartRepository, createCartRepository } from './cart.repository';
import { Cart, CartLine, MAX_CART_LINES, MAX_LINE_QUANTITY } from './cart.types';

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
 * Persisté dans Supabase (`carts`) quand les comptes et la base sont
 * configurés : il suit l'utilisateur d'un navigateur et d'une instance à
 * l'autre. Sans base, il reste en mémoire (perdu au redémarrage). Le contrat
 * de l'API est le même dans les deux cas.
 */
@Injectable()
export class CartService {
  private readonly repository: CartRepository;

  constructor(@Optional() @Inject(CART_REPOSITORY) repository?: CartRepository) {
    this.repository = repository ?? createCartRepository();
  }

  async getCart(ownerId: string): Promise<Cart> {
    const stored = await this.repository.get(ownerId);
    return {
      ownerId,
      items: stored?.items.map((line) => ({ ...line })) ?? [],
      updatedAt: stored?.updatedAt ?? null,
    };
  }

  /** Remplace le panier : le client envoie son état complet après chaque
   *  modification, ce qui rend l'écriture idempotente. */
  async replaceCart(ownerId: string, items: CartLine[]): Promise<Cart> {
    return this.save(ownerId, this.normalize(items));
  }

  /**
   * Fusionne le panier d'un visiteur dans celui du compte, à la connexion.
   *
   * Une référence présente des deux côtés voit ses quantités additionnées,
   * dans la limite du stock. Les instantanés (prix, stock, visuel) du
   * visiteur l'emportent : ils viennent d'être pris sur la fiche.
   */
  async mergeCart(ownerId: string, guestItems: CartLine[]): Promise<Cart> {
    const guest = this.normalize(guestItems);
    // Lecture et écriture atomiques : deux fusions simultanées (deux onglets
    // qui se connectent) cumulent leurs lignes au lieu de s'écraser.
    const stored = await this.repository.mutate(
      ownerId,
      (current) => {
        const merged = new Map<string, CartLine>();
        for (const line of current) merged.set(line.slug, line);
        for (const line of guest) {
          const existing = merged.get(line.slug);
          merged.set(line.slug, copyLine(line, clamp((existing?.quantite ?? 0) + line.quantite, line.stockMax)));
        }
        return [...merged.values()].slice(0, MAX_CART_LINES);
      },
      () => new Date().toISOString(),
    );
    return { ownerId, items: stored.items.map((line) => ({ ...line })), updatedAt: stored.updatedAt };
  }

  /** Doublons fusionnés, quantités bornées par le stock, lignes vides retirées, 50 références au plus. */
  private normalize(items: CartLine[]): CartLine[] {
    const bySlug = new Map<string, CartLine>();
    for (const line of items) {
      const existing = bySlug.get(line.slug);
      bySlug.set(line.slug, copyLine(line, clamp((existing?.quantite ?? 0) + line.quantite, line.stockMax)));
    }
    return [...bySlug.values()].filter((line) => line.quantite > 0).slice(0, MAX_CART_LINES);
  }

  /** Efface de la mémoire les données d'un compte supprimé (#262). */
  forgetOwner(ownerId: string): void {
    this.repository.forgetOwner?.(ownerId);
  }

  private async save(ownerId: string, items: CartLine[]): Promise<Cart> {
    const stored = await this.repository.save(ownerId, items, new Date().toISOString());
    return { ownerId, items: stored.items.map((line) => ({ ...line })), updatedAt: stored.updatedAt };
  }
}
