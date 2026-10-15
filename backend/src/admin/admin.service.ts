import { Injectable } from '@nestjs/common';
import { BottlesService } from '../bottles/bottles.service';
import { UsersService } from '../auth/users.service';

export interface RevenuePoint {
  date: string; // ISO (jour)
  revenue: number;
  orders: number;
}

export interface AdminStats {
  kpis: {
    revenue30d: number | null;
    orders30d: number | null;
    usersCount: number | null;
    criticalStockCount: number;
    totalValue: number;
    totalBottles: number;
  };
  revenueSeries: RevenuePoint[];
  criticalStock: { id: string; nom: string; millesime: string; quantite: number }[];
}

/** Seuil en dessous duquel une référence est considérée en stock critique. */
export const CRITICAL_STOCK_THRESHOLD = 2;

@Injectable()
export class AdminService {
  constructor(
    private readonly bottlesService: BottlesService,
    private readonly usersService: UsersService,
  ) {}

  async getStats(): Promise<AdminStats> {
    const bottles = await this.bottlesService.getAllBottlesUnscoped();
    // Vue plateforme : agrégats sur l'ensemble des caves.
    const stats = {
      totalValue: bottles.reduce((sum, b) => sum + b.valeurUnitaire * b.quantite, 0),
      totalBottles: bottles.reduce((sum, b) => sum + b.quantite, 0),
    };

    // Le checkout n'est pas intégré : ne pas inventer de ventes.
    const revenueSeries: RevenuePoint[] = [];

    const criticalStock = bottles
      .filter((b) => b.quantite <= CRITICAL_STOCK_THRESHOLD)
      .sort((a, b) => a.quantite - b.quantite)
      .map((b) => ({ id: b.id, nom: b.nom, millesime: b.millesime, quantite: b.quantite }));

    return {
      kpis: {
        revenue30d: null,
        orders30d: null,
        usersCount: this.usersService.count(),
        criticalStockCount: criticalStock.length,
        totalValue: stats.totalValue,
        totalBottles: stats.totalBottles,
      },
      revenueSeries,
      criticalStock,
    };
  }
}
