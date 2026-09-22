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
    revenue30d: number;
    orders30d: number;
    usersCount: number;
    criticalStockCount: number;
    totalValue: number;
    totalBottles: number;
  };
  revenueSeries: RevenuePoint[];
  criticalStock: { id: string; nom: string; millesime: string; quantite: number }[];
}

/** Seuil en dessous duquel une référence est considérée en stock critique. */
export const CRITICAL_STOCK_THRESHOLD = 2;

/** Générateur pseudo-aléatoire déterministe (mêmes KPIs à chaque appel d'une même journée). */
function seededRandom(seed: number): number {
  const x = Math.sin(seed) * 10000;
  return x - Math.floor(x);
}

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

    // Pas encore de module commandes : série de revenus simulée de façon
    // déterministe à partir de la valeur du portefeuille (remplacée par les
    // vraies commandes quand le checkout sera branché).
    const dailyBase = stats.totalValue / 600;
    const revenueSeries: RevenuePoint[] = [];
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);

    for (let i = 29; i >= 0; i--) {
      const day = new Date(today.getTime() - i * 86_400_000);
      const seed = day.getTime() / 86_400_000;
      const factor = 0.5 + seededRandom(seed) * 1.2;
      const orders = Math.max(0, Math.round(seededRandom(seed * 7) * 8));
      revenueSeries.push({
        date: day.toISOString().slice(0, 10),
        revenue: Math.round(dailyBase * factor),
        orders,
      });
    }

    const criticalStock = bottles
      .filter((b) => b.quantite <= CRITICAL_STOCK_THRESHOLD)
      .sort((a, b) => a.quantite - b.quantite)
      .map((b) => ({ id: b.id, nom: b.nom, millesime: b.millesime, quantite: b.quantite }));

    return {
      kpis: {
        revenue30d: revenueSeries.reduce((sum, p) => sum + p.revenue, 0),
        orders30d: revenueSeries.reduce((sum, p) => sum + p.orders, 0),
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
