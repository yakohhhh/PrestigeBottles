import { Injectable } from '@nestjs/common';
import { DEV_DEMO_USER_ID } from '../auth/constants';
import { Bottle, BottleCustody, CreateBottleInput } from '../shared/types';
import { ListBottlesQueryDto } from './dto/list-bottles-query.dto';
import { v4 as uuidv4 } from 'uuid';

export interface PaginatedBottles {
  items: Bottle[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

const SEED_BOTTLES: Omit<Bottle, 'id' | 'addedAt' | 'ownerId'>[] = [
  { nom: 'Chateau Margaux', appellation: 'Margaux, 1er Grand Cru Classe', region: 'Bordeaux', millesime: '2015', quantite: 2, valeurUnitaire: 890, confiance: 94, liquidite: 91, tendance12m: 7.2 },
  { nom: 'Dom Perignon', appellation: 'Champagne Brut', region: 'Champagne', millesime: '2012', quantite: 6, valeurUnitaire: 220, confiance: 91, liquidite: 85, tendance12m: 3.1 },
  { nom: 'Petrus', appellation: 'Pomerol', region: 'Bordeaux', millesime: '2010', quantite: 1, valeurUnitaire: 3450, confiance: 96, liquidite: 93, tendance12m: 12.4 },
  { nom: 'Romanee-Conti', appellation: 'Vosne-Romanee Grand Cru', region: 'Bourgogne', millesime: '2016', quantite: 1, valeurUnitaire: 12800, confiance: 89, liquidite: 72, tendance12m: 18.6 },
  { nom: 'Opus One', appellation: 'Napa Valley', region: 'Autre', millesime: '2018', quantite: 2, valeurUnitaire: 420, confiance: 92, liquidite: 78, tendance12m: 5.8 },
  { nom: 'Sassicaia', appellation: 'Bolgheri Sassicaia DOC', region: 'Autre', millesime: '2017', quantite: 3, valeurUnitaire: 280, confiance: 88, liquidite: 74, tendance12m: 4.2 },
  { nom: 'Lafite Rothschild', appellation: 'Pauillac, 1er Grand Cru Classe', region: 'Bordeaux', millesime: '2009', quantite: 3, valeurUnitaire: 1250, confiance: 93, liquidite: 89, tendance12m: 9.1 },
  { nom: 'Krug Grande Cuvee', appellation: 'Champagne Brut', region: 'Champagne', millesime: 'NV', quantite: 12, valeurUnitaire: 180, confiance: 87, liquidite: 82, tendance12m: 2.8 },
  { nom: 'Guigal La Mouline', appellation: 'Cote-Rotie', region: 'Rhone', millesime: '2015', quantite: 4, valeurUnitaire: 320, confiance: 85, liquidite: 68, tendance12m: 6.3 },
  { nom: 'Clos de Tart', appellation: 'Clos de Tart Grand Cru', region: 'Bourgogne', millesime: '2014', quantite: 2, valeurUnitaire: 580, confiance: 90, liquidite: 76, tendance12m: 8.7 },
  { nom: "Chateau d'Yquem", appellation: "Sauternes, 1er Cru Superieur", region: 'Bordeaux', millesime: '2009', quantite: 6, valeurUnitaire: 350, confiance: 91, liquidite: 80, tendance12m: 4.5 },
  { nom: 'Bollinger RD', appellation: 'Champagne Extra Brut', region: 'Champagne', millesime: '2007', quantite: 3, valeurUnitaire: 195, confiance: 86, liquidite: 79, tendance12m: 3.9 },
];

@Injectable()
export class BottlesService {
  private bottles: Map<string, Bottle> = new Map();

  constructor() {
    // Cave de démonstration : uniquement hors production, rattachée au compte démo.
    if (process.env.NODE_ENV !== 'production') {
      for (const seed of SEED_BOTTLES) {
        const id = uuidv4();
        this.bottles.set(id, {
          ...seed,
          id,
          ownerId: DEV_DEMO_USER_ID,
          addedAt: new Date(Date.now() - Math.random() * 86400000 * 30).toISOString(),
        });
      }
    }
  }

  async createBottle(createBottleDto: CreateBottleInput, ownerId: string): Promise<Bottle> {
    const bottle: Bottle = {
      ...createBottleDto,
      id: uuidv4(),
      ownerId,
      addedAt: new Date().toISOString(),
    };

    this.bottles.set(bottle.id, bottle);
    return bottle;
  }

  /** Cave d'un utilisateur, triée par date d'ajout décroissante. */
  async getAllBottles(ownerId: string): Promise<Bottle[]> {
    return Array.from(this.bottles.values())
      .filter((b) => b.ownerId === ownerId)
      .sort((a, b) => new Date(b.addedAt).getTime() - new Date(a.addedAt).getTime());
  }

  /** Ensemble des caves (usage interne admin uniquement — jamais exposé tel quel). */
  async getAllBottlesUnscoped(): Promise<Bottle[]> {
    return Array.from(this.bottles.values()).sort(
      (a, b) => new Date(b.addedAt).getTime() - new Date(a.addedAt).getTime(),
    );
  }

  async listBottles(query: ListBottlesQueryDto, ownerId: string): Promise<PaginatedBottles> {
    const {
      page = 1,
      pageSize = 20,
      search,
      region,
      color,
      millesime,
      priceMin,
      priceMax,
      sortBy = 'addedAt',
      sortOrder = 'desc',
    } = query;

    let items = Array.from(this.bottles.values()).filter((b) => b.ownerId === ownerId);

    if (search) {
      const needle = search.trim().toLowerCase();
      items = items.filter(
        (b) =>
          b.nom.toLowerCase().includes(needle) ||
          b.appellation.toLowerCase().includes(needle),
      );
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

    const total = items.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const start = (page - 1) * pageSize;

    return {
      items: items.slice(start, start + pageSize),
      total,
      page,
      pageSize,
      totalPages,
    };
  }

  async getBottleById(id: string, ownerId: string): Promise<Bottle | null> {
    const bottle = this.bottles.get(id);
    // Une bouteille d'un autre utilisateur est indistinguable d'une bouteille
    // inexistante (pas de fuite d'information).
    if (!bottle || bottle.ownerId !== ownerId) return null;
    return bottle;
  }

  async updateBottle(
    id: string,
    updateBottleDto: Partial<CreateBottleInput>,
    ownerId: string,
  ): Promise<Bottle | null> {
    const bottle = this.bottles.get(id);
    if (!bottle || bottle.ownerId !== ownerId) return null;

    const updatedBottle: Bottle = {
      ...bottle,
      ...updateBottleDto,
      id: bottle.id,
      ownerId: bottle.ownerId,
      addedAt: bottle.addedAt,
    };

    this.bottles.set(id, updatedBottle);
    return updatedBottle;
  }

  /** Affecte la garde (domicile / entrepôt pro / sous douane, #85). */
  async setCustody(id: string, custody: BottleCustody, ownerId: string): Promise<Bottle | null> {
    const bottle = this.bottles.get(id);
    if (!bottle || bottle.ownerId !== ownerId) return null;

    const updated: Bottle = { ...bottle, custody };
    this.bottles.set(id, updated);
    return updated;
  }

  async deleteBottle(id: string, ownerId: string): Promise<boolean> {
    const bottle = this.bottles.get(id);
    if (!bottle || bottle.ownerId !== ownerId) return false;
    return this.bottles.delete(id);
  }

  async getCellarStats(ownerId: string) {
    const bottles = Array.from(this.bottles.values()).filter((b) => b.ownerId === ownerId);

    const totalBottles = bottles.reduce((sum, b) => sum + b.quantite, 0);
    const totalReferences = bottles.length;
    const totalValue = bottles.reduce(
      (sum, b) => sum + b.valeurUnitaire * b.quantite,
      0,
    );
    const averageConfidence =
      bottles.length > 0
        ? Math.round(bottles.reduce((sum, b) => sum + b.confiance, 0) / bottles.length)
        : 0;

    const byRegion: Record<string, number> = {};
    bottles.forEach((b) => {
      byRegion[b.region] = (byRegion[b.region] || 0) + b.quantite;
    });

    return {
      totalBottles,
      totalReferences,
      totalValue,
      averageConfidence,
      byRegion,
    };
  }
}
