import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { v4 as uuidv4 } from 'uuid';
import { UserRole } from '../auth/constants';
import { BottlesService } from '../bottles/bottles.service';
import { BottleFormatName, isEligiblePrice, looksLikeSpirit, MIN_BOTTLE_PRICE_EUR, pricePer75cl } from '../shared/eligibility';
import { CreateListingDto } from './dto/create-listing.dto';
import { ListListingsQueryDto } from './dto/list-listings-query.dto';
import { UpdateListingDto } from './dto/update-listing.dto';
import {
  DELETABLE_STATUSES,
  ListingStatus,
  MarketplaceListing,
  PaginatedListings,
  PUBLIC_LISTING_STATUSES,
  PublicListing,
  SELLABLE_STATUSES,
  SELLER_TRANSITIONS,
  toPublicListing,
} from './listing.types';
import {
  createListingsRepository,
  ListingListQuery,
  ListingPatch,
  LISTINGS_REPOSITORY,
  ListingsRepository,
} from './listings.repository';

/** Champs facultatifs qu'un vendeur peut retirer en envoyant `null`. */
const CLEARABLE_FIELDS = new Set<keyof ListingPatch>(['cellarBottleId', 'wineVintageId', 'condition']);

export interface ListingViewer {
  id: string;
  role: UserRole;
}

function isPublicStatus(status: ListingStatus): boolean {
  return (PUBLIC_LISTING_STATUSES as readonly ListingStatus[]).includes(status);
}

/**
 * Périmètre du site appliqué aux annonces : vins et champagnes (type contrôlé
 * par le DTO, libellé de spiritueux refusé), 50 € minimum par équivalent
 * bouteille 75 cl (un magnum à 80 € vaut 40 € la bouteille : refusé).
 */
export function assertListingEligible(listing: { title: string; priceEur: number; format: BottleFormatName }): void {
  if (looksLikeSpirit(listing.title)) {
    throw new BadRequestException('Les spiritueux ne sont pas acceptés : les annonces sont réservées aux vins et aux champagnes.');
  }
  const per75cl = pricePer75cl(listing.priceEur, listing.format);
  if (!(listing.priceEur >= MIN_BOTTLE_PRICE_EUR) || !isEligiblePrice(per75cl)) {
    throw new BadRequestException(
      `Prix trop bas : ${MIN_BOTTLE_PRICE_EUR} € minimum par bouteille (équivalent 75 cl), soit ${per75cl} € ici.`,
    );
  }
}

/**
 * Annonces de revente entre membres (`marketplace_listings`). Un membre gère
 * ses propres annonces (brouillon → active → réservée / retirée) ; seule une
 * vente conclue, enregistrée par un administrateur, passe une annonce en
 * `vendue` — le déclencheur SQL l'ajoute alors aux observations de marché.
 * Persistées dans Supabase quand les comptes et la base sont configurés,
 * sinon en mémoire.
 */
@Injectable()
export class ListingsService {
  private readonly repository: ListingsRepository;

  constructor(
    private readonly bottlesService: BottlesService,
    @Optional() @Inject(LISTINGS_REPOSITORY) repository?: ListingsRepository,
  ) {
    this.repository = repository ?? createListingsRepository();
  }

  /** Annonces publiques (`active` par défaut), sans identité du vendeur. */
  async listPublic(query: ListListingsQueryDto): Promise<PaginatedListings<PublicListing>> {
    const status = query.status ?? 'active';
    if (!isPublicStatus(status)) {
      throw new BadRequestException('status doit être active, reservee ou vendue pour la liste publique');
    }
    const page = await this.repository.list(this.resolve(query), { statuses: [status] });
    return { ...page, items: page.items.map(toPublicListing) };
  }

  /** Annonces du membre connecté, tous statuts (ou le statut demandé). */
  async listMine(query: ListListingsQueryDto, sellerId: string): Promise<PaginatedListings> {
    return this.repository.list(this.resolve(query), {
      sellerId,
      ...(query.status ? { statuses: [query.status] } : {}),
    });
  }

  /** Toutes les annonces du membre, pour l'export de ses données (#262). */
  async exportData(sellerId: string): Promise<MarketplaceListing[]> {
    const all: MarketplaceListing[] = [];
    for (let page = 1; ; page++) {
      const result = await this.repository.list({ page, pageSize: 100, sortBy: 'createdAt', sortOrder: 'asc' }, { sellerId });
      all.push(...result.items);
      if (page >= result.totalPages) return all;
    }
  }

  /** Efface de la mémoire les données d'un compte supprimé (#262). */
  forgetOwner(ownerId: string): void {
    this.repository.forgetOwner?.(ownerId);
  }

  /**
   * Fiche d'une annonce : publique si elle est active, réservée ou vendue ;
   * sinon visible de son vendeur et des administrateurs seulement (404 pour
   * les autres, sans distinguer « inexistante » de « privée »).
   */
  async getListing(id: string, viewer?: ListingViewer): Promise<PublicListing | MarketplaceListing> {
    const listing = await this.repository.findById(id);
    if (!listing) throw new NotFoundException(`Listing ${id} not found`);
    if (viewer && (viewer.role === 'admin' || viewer.id === listing.sellerId)) return listing;
    if (!isPublicStatus(listing.status)) throw new NotFoundException(`Listing ${id} not found`);
    return toPublicListing(listing);
  }

  async createListing(input: CreateListingDto, sellerId: string): Promise<MarketplaceListing> {
    const now = new Date().toISOString();
    const listing: MarketplaceListing = {
      id: uuidv4(),
      sellerId,
      title: input.title.trim(),
      vintage: input.vintage,
      region: input.region ?? 'Autre',
      wineType: input.wineType,
      format: input.format ?? 'bouteille',
      priceEur: input.priceEur,
      quantity: input.quantity ?? 1,
      description: input.description ?? '',
      images: [...(input.images ?? [])],
      status: input.status ?? 'brouillon',
      createdAt: now,
      updatedAt: now,
    };
    if (input.cellarBottleId) listing.cellarBottleId = input.cellarBottleId.toLowerCase();
    if (input.wineVintageId) listing.wineVintageId = input.wineVintageId.toLowerCase();
    if (input.condition) listing.condition = { ...input.condition };
    if (!listing.title) throw new BadRequestException('title ne peut pas être vide');
    assertListingEligible(listing);
    if (listing.cellarBottleId) await this.assertOwnBottle(listing.cellarBottleId, sellerId);
    return this.repository.insert(listing);
  }

  async updateListing(id: string, input: UpdateListingDto, sellerId: string): Promise<MarketplaceListing> {
    const current = await this.repository.findById(id);
    if (!current || current.sellerId !== sellerId) throw new NotFoundException(`Listing ${id} not found`);
    if (current.status === 'vendue') throw new ConflictException('Une annonce vendue ne peut plus être modifiée');

    const { status, ...fields } = input;
    const patch: ListingPatch = {};
    for (const [key, value] of Object.entries(fields) as [keyof ListingPatch, unknown][]) {
      if (value === undefined) continue;
      if (value === null && !CLEARABLE_FIELDS.has(key)) throw new BadRequestException(`${key} ne peut pas être vide`);
      (patch as Record<string, unknown>)[key] = typeof value === 'string' && key.endsWith('Id') ? value.toLowerCase() : value;
    }
    if (typeof patch.title === 'string') {
      patch.title = patch.title.trim();
      if (!patch.title) throw new BadRequestException('title ne peut pas être vide');
    }
    if (current.status === 'reservee' && Object.keys(patch).length > 0) {
      throw new ConflictException('Annonce réservée : seul son statut peut changer (remettez-la en ligne ou retirez-la)');
    }
    if (status !== undefined && status !== current.status) {
      if (!SELLER_TRANSITIONS[current.status].includes(status)) {
        throw new ConflictException(`Transition impossible : ${current.status} → ${status}`);
      }
      patch.status = status;
    }
    if (Object.keys(patch).length === 0) return current;

    assertListingEligible({
      title: patch.title ?? current.title,
      priceEur: patch.priceEur ?? current.priceEur,
      format: patch.format ?? current.format,
    });
    if (patch.cellarBottleId && patch.cellarBottleId !== current.cellarBottleId) {
      await this.assertOwnBottle(patch.cellarBottleId, sellerId);
    }

    const saved = await this.repository.update(id, patch, { sellerId, statuses: [current.status] });
    if (!saved) throw new ConflictException('L’annonce a changé entre-temps : rechargez-la avant de la modifier');
    return saved;
  }

  async deleteListing(id: string, sellerId: string): Promise<void> {
    const current = await this.repository.findById(id);
    if (!current || current.sellerId !== sellerId) throw new NotFoundException(`Listing ${id} not found`);
    if (!(DELETABLE_STATUSES as readonly ListingStatus[]).includes(current.status)) {
      throw new ConflictException('Retirez l’annonce avant de la supprimer (seuls les brouillons et les annonces retirées peuvent l’être)');
    }
    if (!(await this.repository.delete(id, { sellerId, statuses: DELETABLE_STATUSES }))) {
      throw new ConflictException('L’annonce a changé entre-temps : rechargez-la');
    }
  }

  /** Vente conclue (administrateur) : statut `vendue`, prix et date de vente. */
  async markSold(id: string, soldPriceEur: number): Promise<MarketplaceListing> {
    const current = await this.repository.findById(id);
    if (!current) throw new NotFoundException(`Listing ${id} not found`);
    if (!(SELLABLE_STATUSES as readonly ListingStatus[]).includes(current.status)) {
      throw new ConflictException(`Seule une annonce active ou réservée peut être vendue (statut actuel : ${current.status})`);
    }
    if (!(soldPriceEur >= MIN_BOTTLE_PRICE_EUR)) {
      throw new BadRequestException(`soldPriceEur doit être d'au moins ${MIN_BOTTLE_PRICE_EUR} €`);
    }
    const saved = await this.repository.update(
      id,
      { status: 'vendue', soldPriceEur, soldAt: new Date().toISOString() },
      { statuses: SELLABLE_STATUSES },
    );
    if (!saved) throw new ConflictException('L’annonce a changé entre-temps : rechargez-la');
    return saved;
  }

  private resolve(query: ListListingsQueryDto): ListingListQuery {
    if (query.priceMin !== undefined && query.priceMax !== undefined && query.priceMin > query.priceMax) {
      throw new BadRequestException('priceMin doit être inférieur ou égal à priceMax');
    }
    return {
      page: query.page ?? 1,
      pageSize: query.pageSize ?? 20,
      search: query.search?.trim() || undefined,
      region: query.region,
      wineType: query.wineType,
      vintage: query.vintage,
      format: query.format,
      priceMin: query.priceMin,
      priceMax: query.priceMax,
      sortBy: query.sortBy ?? 'createdAt',
      sortOrder: query.sortOrder ?? 'desc',
    };
  }

  private async assertOwnBottle(bottleId: string, sellerId: string): Promise<void> {
    if (!(await this.bottlesService.getBottleById(bottleId, sellerId))) {
      throw new BadRequestException('cellarBottleId : cette bouteille n’est pas dans votre cave');
    }
  }
}
