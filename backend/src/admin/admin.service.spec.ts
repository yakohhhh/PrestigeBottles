import { describe, expect, it } from 'vitest';
import { UsersService } from '../auth/users.service';
import { BottlesService } from '../bottles/bottles.service';
import { AdminService, CRITICAL_STOCK_LIMIT, CRITICAL_STOCK_THRESHOLD } from './admin.service';

describe('AdminService.getStats', () => {
  it('compte tout le stock critique, même au-delà des lignes affichées (revue PR #179)', async () => {
    const bottles = new BottlesService();
    const total = CRITICAL_STOCK_LIMIT + 50;
    for (let i = 0; i < total; i += 1) {
      await bottles.createBottle({
        nom: `Cuvée ${i}`, appellation: 'Test', region: 'Loire', millesime: '2020',
        quantite: CRITICAL_STOCK_THRESHOLD, valeurUnitaire: 60, confiance: 0, liquidite: 0, tendance12m: 0,
      }, `proprietaire-${i % 3}`);
    }
    const stats = await new AdminService(bottles, new UsersService()).getStats();
    expect(stats.kpis.criticalStockCount).toBe(total);
    expect(stats.criticalStock).toHaveLength(CRITICAL_STOCK_LIMIT);
  });
});
