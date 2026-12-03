import { userDataPersisted } from '../database/supabase-admin';
import { foldText, Page, toPage } from '../database/postgrest';
import { Bottle, BottleCustody, CreateBottleInput, Region, WineColor } from '../shared/types';
import { BottleSortField } from './dto/list-bottles-query.dto';
import { SupabaseBottlesRepository } from './supabase-bottles.repository';

/** Jeton d'injection Nest : absent en production, il permet aux tests d'imposer un dépôt. */
export const BOTTLES_REPOSITORY = Symbol('BOTTLES_REPOSITORY');

/** Requête de liste, valeurs par défaut déjà appliquées par le service. */
export interface BottleListQuery {
  page: number;
  pageSize: number;
  search?: string;
  region?: Region;
  color?: WineColor;
  millesime?: string;
  priceMin?: number;
  priceMax?: number;
  sortBy: BottleSortField;
  sortOrder: 'asc' | 'desc';
}

/** Champs modifiables ; `null` retire un champ facultatif (couleur, état, garde). */
export type BottlePatch = { [K in keyof CreateBottleInput]?: CreateBottleInput[K] | null } & {
  custody?: BottleCustody | null;
};

export interface PlatformCellarSummary {
  totalValue: number;
  totalBottles: number;
  /** Références à faible quantité, de la plus basse à la plus haute (au plus `limit`). */
  lowQuantity: Bottle[];
  /** Nombre total de références à faible quantité, sans la limite d'affichage. */
  lowQuantityCount: number;
}

/**
 * Persistance des caves. Chaque méthode reçoit le propriétaire et ne voit que
 * ses bouteilles : une bouteille d'un autre compte est indiscernable d'une
 * bouteille inexistante.
 */
export interface BottlesRepository {
  insert(bottle: Bottle): Promise<Bottle>;
  /** Cave complète, de l'ajout le plus récent au plus ancien. */
  findAll(ownerId: string): Promise<Bottle[]>;
  list(query: BottleListQuery, ownerId: string): Promise<Page<Bottle>>;
  findById(id: string, ownerId: string): Promise<Bottle | null>;
  update(id: string, patch: BottlePatch, ownerId: string): Promise<Bottle | null>;
  delete(id: string, ownerId: string): Promise<boolean>;
  /** Mémoire seulement : en base, supprimer le compte efface la cave en cascade (#262). */
  forgetOwner?(ownerId: string): void;
  /** Agrégats toutes caves confondues (tableau de bord administrateur). */
  platformSummary(lowQuantityThreshold: number, limit: number): Promise<PlatformCellarSummary>;
}

/** Supabase si les comptes et la base sont configurés, sinon mémoire (dev, tests). */
export function createBottlesRepository(): BottlesRepository {
  return userDataPersisted() ? new SupabaseBottlesRepository() : new InMemoryBottlesRepository();
}

export function applyBottlePatch(bottle: Bottle, patch: BottlePatch): Bottle {
  const next: Bottle = { ...bottle };
  for (const [key, value] of Object.entries(patch) as [keyof BottlePatch, unknown][]) {
    if (value === undefined) continue;
    if (value === null) delete (next as Partial<Bottle>)[key];
    else (next as unknown as Record<string, unknown>)[key] = value;
  }
  return next;
}

function byAddedAtDesc(a: Bottle, b: Bottle): number {
  return new Date(b.addedAt).getTime() - new Date(a.addedAt).getTime();
}

/** Caves en mémoire : perdues au redémarrage, propres à chaque instance. */
export class InMemoryBottlesRepository implements BottlesRepository {
  private readonly bottles = new Map<string, Bottle>();

  async insert(bottle: Bottle): Promise<Bottle> {
    this.bottles.set(bottle.id, bottle);
    return bottle;
  }

  async findAll(ownerId: string): Promise<Bottle[]> {
    return this.owned(ownerId).sort(byAddedAtDesc);
  }

  async list(query: BottleListQuery, ownerId: string): Promise<Page<Bottle>> {
    const { page, pageSize, search, region, color, millesime, priceMin, priceMax, sortBy, sortOrder } = query;
    let items = this.owned(ownerId);
    if (search) {
      const needle = foldText(search.trim());
      items = items.filter((b) => foldText(b.nom).includes(needle) || foldText(b.appellation).includes(needle));
    }
    if (region) items = items.filter((b) => b.region === region);
    if (color) items = items.filter((b) => b.color === color);
    if (millesime) items = items.filter((b) => b.millesime === millesime);
    if (priceMin !== undefined) items = items.filter((b) => b.valeurUnitaire >= priceMin);
    if (priceMax !== undefined) items = items.filter((b) => b.valeurUnitaire <= priceMax);

    const direction = sortOrder === 'asc' ? 1 : -1;
    items.sort((a, b) => {
      switch (sortBy) {
        case 'valeurUnitaire':
          return (a.valeurUnitaire - b.valeurUnitaire) * direction;
        case 'quantite':
          return (a.quantite - b.quantite) * direction;
        case 'nom':
          return a.nom.localeCompare(b.nom, 'fr') * direction;
        case 'millesime':
          return a.millesime.localeCompare(b.millesime) * direction;
        case 'addedAt':
        default:
          return (new Date(a.addedAt).getTime() - new Date(b.addedAt).getTime()) * direction;
      }
    });

    const start = (page - 1) * pageSize;
    return toPage(items.slice(start, start + pageSize), items.length, page, pageSize);
  }

  async findById(id: string, ownerId: string): Promise<Bottle | null> {
    const bottle = this.bottles.get(id);
    return bottle && bottle.ownerId === ownerId ? bottle : null;
  }

  async update(id: string, patch: BottlePatch, ownerId: string): Promise<Bottle | null> {
    const bottle = await this.findById(id, ownerId);
    if (!bottle) return null;
    const updated = applyBottlePatch(bottle, patch);
    this.bottles.set(id, updated);
    return updated;
  }

  async delete(id: string, ownerId: string): Promise<boolean> {
    if (!(await this.findById(id, ownerId))) return false;
    return this.bottles.delete(id);
  }

  forgetOwner(ownerId: string): void {
    for (const bottle of this.owned(ownerId)) this.bottles.delete(bottle.id);
  }

  async platformSummary(lowQuantityThreshold: number, limit: number): Promise<PlatformCellarSummary> {
    const all = [...this.bottles.values()];
    const low = all.filter((b) => b.quantite <= lowQuantityThreshold).sort((a, b) => a.quantite - b.quantite);
    return {
      totalValue: all.reduce((sum, b) => sum + b.valeurUnitaire * b.quantite, 0),
      totalBottles: all.reduce((sum, b) => sum + b.quantite, 0),
      lowQuantity: low.slice(0, limit),
      lowQuantityCount: low.length,
    };
  }

  private owned(ownerId: string): Bottle[] {
    return [...this.bottles.values()].filter((b) => b.ownerId === ownerId);
  }
}
