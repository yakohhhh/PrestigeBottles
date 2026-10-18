import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { describe, expect, it } from 'vitest';
import { BottlesService } from '../bottles/bottles.service';
import { fakeSupabase } from '../database/testing/fake-supabase';
import { CreateListingDto } from './dto/create-listing.dto';
import { ListListingsQueryDto } from './dto/list-listings-query.dto';
import { MarkSoldDto } from './dto/mark-sold.dto';
import { UpdateListingDto } from './dto/update-listing.dto';
import { ListingsService } from './listings.service';
import { ListingRow, listingFromRow, listingPatchToRow, SupabaseListingsRepository } from './supabase-listings.repository';

const SELLER = 'vendeur-a';
const OTHER = 'vendeur-b';

const LISTING: CreateListingDto = {
  title: 'Château Léoville-Las Cases',
  vintage: '2010',
  region: 'Bordeaux',
  wineType: 'vin_rouge',
  priceEur: 320,
};

function makeService() {
  const bottles = new BottlesService();
  return { listings: new ListingsService(bottles), bottles };
}

async function invalidProperties(type: new () => object, payload: object): Promise<string[]> {
  const errors = await validate(plainToInstance(type, payload), { whitelist: true, forbidNonWhitelisted: true });
  return errors.map((error) => error.property).sort();
}

describe('ListingsService — annonces du vendeur', () => {
  it('crée un brouillon invisible du public, visible du vendeur', async () => {
    const { listings } = makeService();
    const draft = await listings.createListing(LISTING, SELLER);

    expect(draft).toMatchObject({ status: 'brouillon', format: 'bouteille', quantity: 1, sellerId: SELLER, images: [] });
    expect((await listings.listPublic({})).total).toBe(0);
    await expect(listings.getListing(draft.id)).rejects.toBeInstanceOf(NotFoundException);
    expect(await listings.getListing(draft.id, { id: SELLER, role: 'user' })).toMatchObject({ id: draft.id, sellerId: SELLER });
    expect((await listings.listMine({}, SELLER)).items.map((item) => item.id)).toEqual([draft.id]);
    expect((await listings.listMine({}, OTHER)).total).toBe(0);
  });

  it('publie, réserve, remet en ligne puis retire selon les transitions autorisées', async () => {
    const { listings } = makeService();
    const draft = await listings.createListing(LISTING, SELLER);

    const active = await listings.updateListing(draft.id, { status: 'active' }, SELLER);
    expect(active.status).toBe('active');
    const publicView = await listings.getListing(draft.id);
    expect(publicView).not.toHaveProperty('sellerId');
    expect((await listings.listPublic({})).items.map((item) => item.id)).toEqual([draft.id]);

    expect((await listings.updateListing(draft.id, { status: 'reservee' }, SELLER)).status).toBe('reservee');
    await expect(listings.updateListing(draft.id, { priceEur: 300 }, SELLER)).rejects.toBeInstanceOf(ConflictException);
    expect((await listings.updateListing(draft.id, { status: 'active' }, SELLER)).status).toBe('active');
    expect((await listings.updateListing(draft.id, { status: 'retiree' }, SELLER)).status).toBe('retiree');
    await expect(listings.updateListing(draft.id, { status: 'reservee' }, SELLER)).rejects.toThrow(/retiree → reservee/);
  });

  it('refuse qu’un vendeur marque lui-même une vente ou touche l’annonce d’un autre', async () => {
    const { listings } = makeService();
    const listing = await listings.createListing({ ...LISTING, status: 'active' }, SELLER);

    await expect(listings.updateListing(listing.id, { status: 'vendue' } as never, SELLER)).rejects.toBeInstanceOf(ConflictException);
    await expect(listings.updateListing(listing.id, { priceEur: 400 }, OTHER)).rejects.toBeInstanceOf(NotFoundException);
    await expect(listings.deleteListing(listing.id, OTHER)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('ne supprime qu’un brouillon ou une annonce retirée', async () => {
    const { listings } = makeService();
    const listing = await listings.createListing({ ...LISTING, status: 'active' }, SELLER);
    await expect(listings.deleteListing(listing.id, SELLER)).rejects.toBeInstanceOf(ConflictException);
    await listings.updateListing(listing.id, { status: 'retiree' }, SELLER);
    await listings.deleteListing(listing.id, SELLER);
    expect((await listings.listMine({}, SELLER)).total).toBe(0);
  });

  it('enregistre une vente conclue (administrateur) et fige l’annonce', async () => {
    const { listings } = makeService();
    const listing = await listings.createListing({ ...LISTING, status: 'active' }, SELLER);

    const sold = await listings.markSold(listing.id, 310);
    expect(sold).toMatchObject({ status: 'vendue', soldPriceEur: 310 });
    expect(sold.soldAt).toBeTruthy();
    await expect(listings.markSold(listing.id, 310)).rejects.toBeInstanceOf(ConflictException);
    await expect(listings.updateListing(listing.id, { title: 'Autre' }, SELLER)).rejects.toThrow(/vendue/);
    expect((await listings.listPublic({ status: 'vendue' })).items.map((item) => item.id)).toEqual([listing.id]);

    const draft = await listings.createListing(LISTING, SELLER);
    await expect(listings.markSold(draft.id, 310)).rejects.toBeInstanceOf(ConflictException);
  });

  it('rattache une bouteille de la cave du vendeur uniquement', async () => {
    const { listings, bottles } = makeService();
    const bottle = await bottles.createBottle({
      nom: 'Léoville', appellation: 'Saint-Julien', region: 'Bordeaux', millesime: '2010',
      quantite: 1, valeurUnitaire: 300, confiance: 80, liquidite: 70, tendance12m: 3,
    }, SELLER);
    expect((await listings.createListing({ ...LISTING, cellarBottleId: bottle.id }, SELLER)).cellarBottleId).toBe(bottle.id);
    await expect(listings.createListing({ ...LISTING, cellarBottleId: bottle.id }, OTHER)).rejects.toThrow(/pas dans votre cave/);
  });

  it('filtre, trie et pagine la liste publique', async () => {
    const { listings } = makeService();
    await listings.createListing({ ...LISTING, status: 'active', priceEur: 900 }, SELLER);
    await listings.createListing({ ...LISTING, title: 'Krug Clos du Mesnil', wineType: 'champagne', region: 'Champagne', priceEur: 1200, status: 'active' }, OTHER);
    await listings.createListing({ ...LISTING, title: 'Brouillon', priceEur: 60 }, OTHER);

    expect((await listings.listPublic({ wineType: 'champagne' })).items.map((item) => item.title)).toEqual(['Krug Clos du Mesnil']);
    expect((await listings.listPublic({ search: 'leoville' })).total).toBe(1);
    expect((await listings.listPublic({ sortBy: 'priceEur', sortOrder: 'asc' })).items.map((item) => item.priceEur)).toEqual([900, 1200]);
    expect((await listings.listPublic({ pageSize: 1, page: 2 })).items).toHaveLength(1);
    await expect(listings.listPublic({ status: 'brouillon' })).rejects.toBeInstanceOf(BadRequestException);
    await expect(listings.listPublic({ priceMin: 500, priceMax: 100 })).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('ListingsService — périmètre du site', () => {
  it.each([
    ['un prix unitaire sous 50 €', { priceEur: 45 }, /50 €/],
    ['un grand format sous 50 € l’équivalent 75 cl', { priceEur: 80, format: 'magnum' as const }, /40 € ici/],
    ['un spiritueux', { title: 'Whisky Single Malt 18 ans' }, /spiritueux/],
  ])('refuse %s', async (_label, overrides, message) => {
    const { listings } = makeService();
    await expect(listings.createListing({ ...LISTING, ...overrides }, SELLER)).rejects.toThrow(message);
  });

  it('applique le seuil aussi aux modifications', async () => {
    const { listings } = makeService();
    const listing = await listings.createListing(LISTING, SELLER);
    await expect(listings.updateListing(listing.id, { format: 'imperiale' }, SELLER)).rejects.toThrow(/50 €/);
    expect((await listings.updateListing(listing.id, { format: 'demi-bouteille', priceEur: 50 }, SELLER)).format).toBe('demi-bouteille');
  });
});

describe('DTO des annonces', () => {
  it('accepte une annonce complète', async () => {
    expect(await invalidProperties(CreateListingDto, {
      ...LISTING, format: 'magnum', quantity: 2, description: 'Caisse bois d’origine',
      images: ['https://images.example/a.jpg'], condition: { ullage: 'bas-goulot', owc: true },
      cellarBottleId: '0f1e2d3c-4b5a-4968-8776-655443322110', status: 'active',
    })).toEqual([]);
  });

  it.each([
    ['priceEur', 49],
    ['priceEur', '120'],
    ['wineType', 'whisky'],
    ['format', 'pinte'],
    ['vintage', '10'],
    ['status', 'vendue'],
    ['cellarBottleId', 'pas-un-uuid'],
    ['images', ['javascript:alert(1)']],
    ['quantity', 0],
  ])('rejette %s = %j', async (field, value) => {
    expect(await invalidProperties(CreateListingDto, { ...LISTING, [field]: value })).toEqual([field]);
  });

  it('interdit au vendeur le statut vendue et borne le prix de vente', async () => {
    expect(await invalidProperties(UpdateListingDto, { status: 'reservee' })).toEqual([]);
    expect(await invalidProperties(UpdateListingDto, { status: 'vendue' })).toEqual(['status']);
    expect(await invalidProperties(MarkSoldDto, { soldPriceEur: 49.5 })).toEqual(['soldPriceEur']);
    expect(await invalidProperties(MarkSoldDto, { soldPriceEur: 75 })).toEqual([]);
  });

  it('convertit la query string de la liste', async () => {
    const dto = plainToInstance(ListListingsQueryDto, { page: '2', priceMin: '100', wineType: 'champagne' });
    expect(await validate(dto)).toHaveLength(0);
    expect(dto).toMatchObject({ page: 2, pageSize: 20, priceMin: 100, sortBy: 'createdAt', sortOrder: 'desc' });
  });
});

// ─── Dépôt Supabase (client simulé) ──────────────────────────────────────────

const LISTING_ID = '9a8b7c6d-5e4f-4a3b-9c2d-1e0f9a8b7c6d';
const SELLER_UUID = '1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d';
const ROW: ListingRow = {
  id: LISTING_ID,
  seller_id: SELLER_UUID,
  cellar_bottle_id: null,
  wine_vintage_id: null,
  title: 'Château Léoville-Las Cases',
  vintage: '2010',
  region: 'Bordeaux',
  wine_type: 'vin_rouge',
  format: 'bouteille',
  price_eur: '320.00',
  quantity: 1,
  description: '',
  images: [],
  condition: null,
  status: 'active',
  sold_price_eur: null,
  sold_at: null,
  created_at: '2026-10-18T08:00:00+00:00',
  updated_at: '2026-10-18T08:00:00+00:00',
};

describe('SupabaseListingsRepository', () => {
  it('convertit lignes et modifications', () => {
    expect(listingFromRow({ ...ROW, sold_price_eur: '310.00', sold_at: '2026-10-19T10:00:00+00:00', status: 'vendue' }))
      .toMatchObject({ priceEur: 320, soldPriceEur: 310, soldAt: '2026-10-19T10:00:00.000Z', wineType: 'vin_rouge' });
    expect(listingPatchToRow({ priceEur: 330, wineType: 'champagne', condition: undefined, cellarBottleId: undefined }))
      .toEqual({ price_eur: 330, wine_type: 'champagne' });
  });

  it('liste publique : statuts publics seulement, filtres en SQL', async () => {
    const { db, queries } = fakeSupabase([{ data: [ROW], count: 1 }]);
    const service = new ListingsService(new BottlesService(), new SupabaseListingsRepository(db));
    const page = await service.listPublic({ wineType: 'vin_rouge', priceMin: 100, sortBy: 'priceEur', sortOrder: 'asc' });

    expect(page.items[0]).not.toHaveProperty('sellerId');
    const [list] = queries;
    expect(list.table).toBe('marketplace_listings');
    expect(list.call('in')).toEqual(['status', ['active']]);
    expect(list.has('eq', 'wine_type', 'vin_rouge') && list.has('gte', 'price_eur', 100)).toBe(true);
    expect(list.all('order')[0]).toEqual(['price_eur', { ascending: true }]);
  });

  it('transition gardée par vendeur et statut courant dans le WHERE', async () => {
    const { db, queries } = fakeSupabase([{ data: ROW }, { data: { ...ROW, status: 'reservee' } }]);
    const service = new ListingsService(new BottlesService(), new SupabaseListingsRepository(db));
    expect((await service.updateListing(LISTING_ID, { status: 'reservee' }, SELLER_UUID)).status).toBe('reservee');

    const update = queries[1];
    expect(update.call('update')).toEqual([{ status: 'reservee' }]);
    expect(update.has('eq', 'id', LISTING_ID) && update.has('eq', 'seller_id', SELLER_UUID)).toBe(true);
    expect(update.call('in')).toEqual(['status', ['active']]);
  });

  it('vente conclue : statut, prix et date en une écriture conditionnelle', async () => {
    const { db, queries } = fakeSupabase([{ data: ROW }, { data: { ...ROW, status: 'vendue', sold_price_eur: 310, sold_at: '2026-10-19T10:00:00+00:00' } }]);
    const service = new ListingsService(new BottlesService(), new SupabaseListingsRepository(db));
    expect((await service.markSold(LISTING_ID, 310)).status).toBe('vendue');

    const update = queries[1];
    expect(update.call('update')?.[0]).toMatchObject({ status: 'vendue', sold_price_eur: 310, sold_at: expect.any(String) });
    expect(update.call('in')).toEqual(['status', ['active', 'reservee']]);
    expect(update.all('eq').some(([column]) => column === 'seller_id')).toBe(false);
  });

  it('signale une écriture concurrente (garde non satisfaite) par un 409', async () => {
    const { db } = fakeSupabase([{ data: ROW }, { data: null }]);
    const service = new ListingsService(new BottlesService(), new SupabaseListingsRepository(db));
    await expect(service.updateListing(LISTING_ID, { status: 'retiree' }, SELLER_UUID)).rejects.toBeInstanceOf(ConflictException);
  });
});
