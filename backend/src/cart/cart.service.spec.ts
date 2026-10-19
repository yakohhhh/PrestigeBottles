import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { describe, expect, it } from 'vitest';
import { fakeSupabase } from '../database/testing/fake-supabase';
import { cartItemsFromJson, SupabaseCartRepository } from './cart.repository';
import { CartService } from './cart.service';
import { CartLine } from './cart.types';
import { CartItemsDto } from './dto/cart-items.dto';

function line(slug: string, quantite: number, overrides: Partial<CartLine> = {}): CartLine {
  return { slug, nom: 'Château Test', millesime: '2018', prix: 100, quantite, stockMax: 5, ...overrides };
}

describe('CartService (#29)', () => {
  it('renvoie un panier vide pour un compte sans panier', async () => {
    expect(await new CartService().getCart('u1')).toEqual({ ownerId: 'u1', items: [], updatedAt: null });
  });

  it('enregistre et relit le panier d’un compte', async () => {
    const service = new CartService();
    const saved = await service.replaceCart('u1', [line('a', 2)]);

    expect(saved.items).toEqual([line('a', 2)]);
    expect(saved.updatedAt).not.toBeNull();
    expect((await service.getCart('u1')).items).toEqual([line('a', 2)]);
  });

  it('isole les paniers par compte', async () => {
    const service = new CartService();
    await service.replaceCart('u1', [line('a', 2)]);
    expect((await service.getCart('u2')).items).toEqual([]);
  });

  it('borne les quantités au stock et fusionne les doublons', async () => {
    const service = new CartService();
    const saved = await service.replaceCart('u1', [line('a', 4), line('a', 3), line('b', 1, { stockMax: 1 })]);
    expect(saved.items).toEqual([line('a', 5), line('b', 1, { stockMax: 1 })]);
  });

  it('ne laisse pas modifier le panier renvoyé de l’extérieur', async () => {
    const service = new CartService();
    await service.replaceCart('u1', [line('a', 2)]);
    (await service.getCart('u1')).items[0].quantite = 99;
    expect((await service.getCart('u1')).items[0].quantite).toBe(2);
  });

  describe('fusion du panier visiteur à la connexion', () => {
    it('reprend le panier visiteur quand le compte n’en a pas', async () => {
      const service = new CartService();
      expect((await service.mergeCart('u1', [line('a', 2)])).items).toEqual([line('a', 2)]);
    });

    it('additionne les quantités d’une même référence, dans la limite du stock', async () => {
      const service = new CartService();
      await service.replaceCart('u1', [line('a', 2), line('b', 1)]);

      const merged = await service.mergeCart('u1', [line('a', 2), line('c', 1)]);
      expect(merged.items).toEqual([line('a', 4), line('b', 1), line('c', 1)]);

      const capped = await service.mergeCart('u1', [line('a', 3)]);
      expect(capped.items.find((item) => item.slug === 'a')?.quantite).toBe(5);
    });

    it('retient les instantanés du visiteur, plus récents', async () => {
      const service = new CartService();
      await service.replaceCart('u1', [line('a', 1, { prix: 100 })]);
      const merged = await service.mergeCart('u1', [line('a', 1, { prix: 120, stockMax: 3 })]);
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

describe('SupabaseCartRepository', () => {
  const OWNER = '0b6c1f9e-3c1d-4f2a-8b7e-6d5c4b3a2f10';

  it('lit le panier du seul compte demandé', async () => {
    const { db, queries } = fakeSupabase([
      { data: { owner_id: OWNER, items: [line('a', 2)], updated_at: '2026-10-18T09:00:00.5+00:00' } },
    ]);
    const cart = await new CartService(new SupabaseCartRepository(db)).getCart(OWNER);

    expect(cart).toEqual({ ownerId: OWNER, items: [line('a', 2)], updatedAt: '2026-10-18T09:00:00.500Z' });
    expect(queries[0].table).toBe('carts');
    expect(queries[0].has('eq', 'owner_id', OWNER)).toBe(true);
  });

  it('remplace le panier par upsert sur owner_id', async () => {
    const { db, queries } = fakeSupabase((query) => ({ data: query.call('upsert')?.[0] ?? null }));
    const service = new CartService(new SupabaseCartRepository(db));
    await service.replaceCart(OWNER, [line('a', 2)]);

    const upsert = queries.find((query) => query.operation === 'upsert')!;
    expect(upsert.call('upsert')?.[1]).toEqual({ onConflict: 'owner_id' });
    expect((upsert.call('upsert')?.[0] as { owner_id: string }).owner_id).toBe(OWNER);
  });

  it('fusionne dans un panier inexistant par insert, après normalisation', async () => {
    const { db, queries } = fakeSupabase((query) => {
      if (query.operation === 'select') return { data: null };
      return { data: [query.call('insert')?.[0]] };
    });
    const merged = await new CartService(new SupabaseCartRepository(db)).mergeCart(OWNER, [line('a', 4), line('a', 3)]);

    expect(merged.items).toEqual([line('a', 5)]);
    expect(queries.some((query) => query.operation === 'insert')).toBe(true);
  });

  it('recommence la fusion quand le panier a changé entre lecture et écriture (revue PR #179)', async () => {
    const before = { owner_id: OWNER, items: [line('a', 1)], updated_at: '2026-10-19T09:00:00+00:00' };
    // Un autre onglet ajoute « b » juste après notre lecture.
    const concurrent = { owner_id: OWNER, items: [line('a', 1), line('b', 1)], updated_at: '2026-10-19T09:00:01+00:00' };
    let reads = 0;
    const { db, queries } = fakeSupabase((query) => {
      if (query.operation === 'select') return { data: reads++ === 0 ? before : concurrent };
      const guarded = query.all('eq').find(([column]) => column === 'updated_at')?.[1];
      // Compare-and-swap : la première écriture vise l'ancien horodatage et n'atteint aucune ligne.
      if (guarded === before.updated_at) return { data: [] };
      return { data: [{ owner_id: OWNER, ...(query.call('update')?.[0] as object) }] };
    });
    const merged = await new CartService(new SupabaseCartRepository(db)).mergeCart(OWNER, [line('c', 1)]);

    expect(merged.items.map((item) => item.slug)).toEqual(['a', 'b', 'c']);
    expect(queries.filter((query) => query.operation === 'update')).toHaveLength(2);
  });

  it('deux fusions simultanées en mémoire gardent toutes les lignes (revue PR #179)', async () => {
    const service = new CartService();
    await Promise.all([service.mergeCart(OWNER, [line('a', 1)]), service.mergeCart(OWNER, [line('b', 1)])]);
    expect((await service.getCart(OWNER)).items.map((item) => item.slug).sort()).toEqual(['a', 'b']);
  });

  it('écarte les lignes jsonb mal formées', () => {
    expect(cartItemsFromJson([line('a', 1), { slug: 3 }, null, 'x'])).toEqual([line('a', 1)]);
    expect(cartItemsFromJson({})).toEqual([]);
  });
});
