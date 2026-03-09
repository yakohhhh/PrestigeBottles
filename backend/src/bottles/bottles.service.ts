import { Injectable } from '@nestjs/common';
import { Bottle, CreateBottleDto } from '../shared/types';
import { v4 as uuidv4 } from 'uuid';

const SEED_BOTTLES: Omit<Bottle, 'id' | 'addedAt'>[] = [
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
    for (const seed of SEED_BOTTLES) {
      const id = uuidv4();
      this.bottles.set(id, { ...seed, id, addedAt: new Date(Date.now() - Math.random() * 86400000 * 30).toISOString() });
    }
  }

  async createBottle(createBottleDto: CreateBottleDto): Promise<Bottle> {
    const bottle: Bottle = {
      id: uuidv4(),
      ...createBottleDto,
      addedAt: new Date().toISOString(),
    };

    this.bottles.set(bottle.id, bottle);
    return bottle;
  }

  async getAllBottles(): Promise<Bottle[]> {
    return Array.from(this.bottles.values()).sort(
      (a, b) => new Date(b.addedAt).getTime() - new Date(a.addedAt).getTime(),
    );
  }

  async getBottleById(id: string): Promise<Bottle | null> {
    return this.bottles.get(id) || null;
  }

  async updateBottle(
    id: string,
    updateBottleDto: Partial<CreateBottleDto>,
  ): Promise<Bottle | null> {
    const bottle = this.bottles.get(id);
    if (!bottle) return null;

    const updatedBottle: Bottle = {
      ...bottle,
      ...updateBottleDto,
    };

    this.bottles.set(id, updatedBottle);
    return updatedBottle;
  }

  async deleteBottle(id: string): Promise<boolean> {
    return this.bottles.delete(id);
  }

  async getCellarStats() {
    const bottles = Array.from(this.bottles.values());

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
