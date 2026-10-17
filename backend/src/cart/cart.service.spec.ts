import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { describe, expect, it } from 'vitest';
import { CartService } from './cart.service';
import { CartLine } from './cart.types';
import { CartItemsDto } from './dto/cart-items.dto';

function line(slug: string, quantite: number, overrides: Partial<CartLine> = {}): CartLine {
  return { slug, nom: 'Château Test', millesime: '2018', prix: 100, quantite, stockMax: 5, ...overrides };
}

describe('CartService (#29)', () => {
  it('renvoie un panier vide pour un compte sans panier', () => {
    expect(new CartService().getCart('u1')).toEqual({ ownerId: 'u1', items: [], updatedAt: null });
  });

  it('enregistre et relit le panier d’un compte', () => {
    const service = new CartService();
    const saved = service.replaceCart('u1', [line('a', 2)]);

    expect(saved.items).toEqual([line('a', 2)]);
    expect(saved.updatedAt).not.toBeNull();
    expect(service.getCart('u1').items).toEqual([line('a', 2)]);
  });

  it('isole les paniers par compte', () => {
    const service = new CartService();
    service.replaceCart('u1', [line('a', 2)]);
    expect(service.getCart('u2').items).toEqual([]);
  });

  it('borne les quantités au stock et fusionne les doublons', () => {
    const service = new CartService();
    const saved = service.replaceCart('u1', [line('a', 4), line('a', 3), line('b', 1, { stockMax: 1 })]);
    expect(saved.items).toEqual([line('a', 5), line('b', 1, { stockMax: 1 })]);
  });

  it('ne laisse pas modifier le panier renvoyé de l’extérieur', () => {
    const service = new CartService();
    service.replaceCart('u1', [line('a', 2)]);
    service.getCart('u1').items[0].quantite = 99;
    expect(service.getCart('u1').items[0].quantite).toBe(2);
  });

  describe('fusion du panier visiteur à la connexion', () => {
    it('reprend le panier visiteur quand le compte n’en a pas', () => {
      const service = new CartService();
      expect(service.mergeCart('u1', [line('a', 2)]).items).toEqual([line('a', 2)]);
    });

    it('additionne les quantités d’une même référence, dans la limite du stock', () => {
      const service = new CartService();
      service.replaceCart('u1', [line('a', 2), line('b', 1)]);

      const merged = service.mergeCart('u1', [line('a', 2), line('c', 1)]);
      expect(merged.items).toEqual([line('a', 4), line('b', 1), line('c', 1)]);

      const capped = service.mergeCart('u1', [line('a', 3)]);
      expect(capped.items.find((item) => item.slug === 'a')?.quantite).toBe(5);
    });

    it('retient les instantanés du visiteur, plus récents', () => {
      const service = new CartService();
      service.replaceCart('u1', [line('a', 1, { prix: 100 })]);
      const merged = service.mergeCart('u1', [line('a', 1, { prix: 120, stockMax: 3 })]);
      expect(merged.items).toEqual([line('a', 2, { prix: 120, stockMax: 3 })]);
    });
  });
});

describe('CartItemsDto', () => {
  async function errors(input: unknown) {
    const dto = plainToInstance(CartItemsDto, input);
    const result = await validate(dto, { whitelist: true, forbidNonWhitelisted: true });
    return result.flatMap(function flatten(error): string[] {
      return [error.property, ...(error.children ?? []).flatMap(flatten)];
    });
  }

  it('accepte un panier valide', async () => {
    expect(await errors({ items: [line('chateau-petrus-2018', 2, { image: 'https://images.unsplash.com/x?w=1' })] })).toEqual([]);
    expect(await errors({ items: [line('a', 1, { image: '/assets/bottle.jpg' })] })).toEqual([]);
  });

  it.each([
    ['une quantité nulle', { quantite: 0 }],
    ['une quantité décimale', { quantite: 1.5 }],
    ['une quantité excessive', { quantite: 1000 }],
    ['un prix négatif', { prix: -1 }],
    ['un slug hors format', { slug: '../admin' }],
    ['un millésime libre', { millesime: '<script>' }],
    ['un visuel en javascript:', { image: 'javascript:alert(1)' }],
    ['un visuel sur un autre hôte sans schéma', { image: '//evil.example/x.png' }],
    ['un visuel en http', { image: 'http://evil.example/x.png' }],
    ['un visuel avec antislash, lu comme //hote', { image: '/\\evil.example/x.png' }],
  ])('refuse %s', async (_label, overrides) => {
    expect(await errors({ items: [line('a', 1, overrides as Partial<CartLine>)] })).not.toEqual([]);
  });

  it('refuse les champs inconnus et un panier démesuré', async () => {
    expect(await errors({ items: [{ ...line('a', 1), ownerId: 'u2' }] })).not.toEqual([]);
    expect(await errors({ items: Array.from({ length: 51 }, (_, i) => line(`a${i}`, 1)) })).not.toEqual([]);
    expect(await errors({ items: 'pas un tableau' })).not.toEqual([]);
  });
});
