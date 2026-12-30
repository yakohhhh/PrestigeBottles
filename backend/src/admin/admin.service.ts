import { Injectable } from '@nestjs/common';
import { BottlesService } from '../bottles/bottles.service';
import { UsersService } from '../auth/users.service';
import { countProfiles } from '../database/profiles';
import { userDataPersisted } from '../database/supabase-admin';
import { PilotWeek, pilotWeekly } from '../common/pilot-events';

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
    /** Somme des valeurs déclarées par les propriétaires (pas une cote de marché). */
    totalValue: number;
    totalBottles: number;
  };
  revenueSeries: RevenuePoint[];
  criticalStock: { id: string; nom: string; millesime: string; quantite: number }[];
  /** Indicateurs du pilote par semaine, 12 semaines au plus (#161). Vide sans base. */
  pilotWeekly: PilotWeek[];
}

/** Seuil en dessous duquel une référence est considérée en stock critique. */
export const CRITICAL_STOCK_THRESHOLD = 2;
/** Lignes de stock critique renvoyées au tableau de bord. */
export const CRITICAL_STOCK_LIMIT = 100;

@Injectable()
export class AdminService {
  constructor(
    private readonly bottlesService: BottlesService,
    private readonly usersService: UsersService,
  ) {}

  async getStats(): Promise<AdminStats> {
    // Vue plateforme : agrégats sur l'ensemble des caves.
    const summary = await this.bottlesService.getPlatformSummary(CRITICAL_STOCK_THRESHOLD, CRITICAL_STOCK_LIMIT);

    // Le checkout n'est pas intégré : ne pas inventer de ventes.
    const revenueSeries: RevenuePoint[] = [];

    const criticalStock = summary.lowQuantity
      .map((b) => ({ id: b.id, nom: b.nom, millesime: b.millesime, quantite: b.quantite }));

    return {
      kpis: {
        revenue30d: null,
        orders30d: null,
        usersCount: await this.usersCount(),
        criticalStockCount: summary.lowQuantityCount,
        totalValue: summary.totalValue,
        totalBottles: summary.totalBottles,
      },
      revenueSeries,
      criticalStock,
      pilotWeekly: await pilotWeekly(),
    };
  }

  /** Comptes Supabase comptés via `profiles` ; comptes de démo en mémoire sinon. */
  private async usersCount(): Promise<number | null> {
    return userDataPersisted() ? countProfiles() : this.usersService.count();
  }
}
