import { Injectable } from '@nestjs/common';
import { Bottle, CreateBottleDto } from '../shared/types';
import { v4 as uuidv4 } from 'uuid';

@Injectable()
export class BottlesService {
  private bottles: Map<string, Bottle> = new Map();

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
    return Array.from(this.bottles.values());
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

    const totalBottles = bottles.length;
    const totalValue = bottles.reduce(
      (sum, b) => sum + b.valeurUnitaire * b.quantite,
      0,
    );
    const averageConfidence =
      bottles.length > 0
        ? bottles.reduce((sum, b) => sum + b.confiance, 0) / bottles.length
        : 0;

    const byRegion = {};
    bottles.forEach((b) => {
      byRegion[b.region] = (byRegion[b.region] || 0) + b.quantite;
    });

    return {
      totalBottles,
      totalValue,
      averageConfidence,
      byRegion,
    };
  }
}
