import { describe, expect, it } from 'vitest';
import { computeLiquidity, computeTrend12m, liquidityLevel, type LiquiditySale } from './liquidity';

const AS_OF = '2026-12-10T15:30:00.000Z';

function day(daysAgo: number): string {
  return new Date(Date.parse('2026-12-10T00:00:00Z') - daysAgo * 86_400_000).toISOString().slice(0, 10);
}

let seq = 0;
function sale(daysAgo: number, house = "Christie's", price = 900, saleKey?: string): LiquiditySale {
  seq += 1;
  return { saleKey: saleKey ?? `${house}|${day(daysAgo)}|${seq}`, house, day: day(daysAgo), priceEur75cl: price };
}

describe('liquidité calculée sur les ventes (#258)', () => {
  it('inconnue (null, jamais 0) sans vente sur 36 mois, ventes plus anciennes ou futures comprises', () => {
    for (const sales of [[], [sale(1200)], [sale(-5)]]) {
      const liquidity = computeLiquidity(sales, AS_OF);
      expect(liquidity).toMatchObject({ score: null, level: null, salesCount: 0, averageIntervalDays: null });
      expect(liquidity.explanation).toContain('inconnue');
    }
  });

  it('trois composantes : volume (50), maisons (20), fréquence (30)', () => {
    const houses = ["Christie's", "Sotheby's", 'Bonhams', 'Artcurial'];
    // 12 ventes, 4 maisons, la plus ancienne à 300 j : une vente tous les 25 jours → 100.
    const top = computeLiquidity(Array.from({ length: 12 }, (_, i) => sale(300 - i * 25, houses[i % 4])), AS_OF);
    expect(top).toMatchObject({ score: 100, level: 'haute', salesCount: 12, housesCount: 4, averageIntervalDays: 25 });

    // 1 vente il y a 20 j dans 1 maison : 50/12 + 20/4 + 30 (délai 20 j) = 39.
    expect(computeLiquidity([sale(20)], AS_OF)).toMatchObject({ score: 39, level: 'basse', averageIntervalDays: 20 });

    // 3 ventes, 2 maisons, la plus ancienne à 600 j : délai 200 j → 12,5 + 10 + 8 = 31.
    expect(computeLiquidity([sale(600), sale(300, "Sotheby's"), sale(10)], AS_OF).score).toBe(31);
  });

  it('les lots d\'une même vente ne comptent qu\'une fois ; le délai court jusqu\'à aujourd\'hui', () => {
    const sameSale = [sale(100, "Christie's", 900, 'vente-1'), sale(100, "Christie's", 950, 'vente-1')];
    expect(computeLiquidity(sameSale, AS_OF)).toMatchObject({ salesCount: 1, averageIntervalDays: 100 });
    // Deux ventes rapprochées mais il y a deux ans : délai moyen d'un an, pas « liquide ».
    const stale = computeLiquidity([sale(730), sale(720)], AS_OF);
    expect(stale.averageIntervalDays).toBe(365);
    expect(stale.level).toBe('basse');
  });

  it('explication lisible : ventes, maisons, délai moyen, dernière vente', () => {
    const liquidity = computeLiquidity([sale(400), sale(200, "Sotheby's"), sale(30)], AS_OF);
    expect(liquidity.explanation).toBe(
      `3 ventes distinctes sur 36 mois, 2 maisons de ventes, une vente tous les 133 jours en moyenne (dernière le ${day(30).split('-').reverse().join('/')}).`,
    );
  });

  it('niveaux partagés : haute ≥ 75, moyenne ≥ 50, basse en dessous, null si inconnu', () => {
    expect([liquidityLevel(75), liquidityLevel(74), liquidityLevel(50), liquidityLevel(49), liquidityLevel(null)]).toEqual([
      'haute', 'moyenne', 'moyenne', 'basse', null,
    ]);
  });
});

describe('tendance 12 mois calculée sur les ventes (#258)', () => {
  it('médiane des 12 derniers mois vs les 12 précédents', () => {
    const trend = computeTrend12m([sale(30, 'A', 1100), sale(200, 'B', 1100), sale(400, 'C', 1000), sale(600, 'D', 1000)], AS_OF);
    expect(trend).toMatchObject({ pct: 10, recentSales: 2, priorSales: 2 });
    expect(trend.explanation).toContain('2 ventes distinctes sur les 12 derniers mois, 2 sur les 12 précédents');
  });

  it('null sans 2 ventes distinctes dans chaque période, en le disant', () => {
    const trend = computeTrend12m([sale(30, 'A', 1100), sale(200, 'B', 1100), sale(400, 'C', 1000)], AS_OF);
    expect(trend.pct).toBeNull();
    expect(trend.explanation).toContain('minimum 2 dans chaque période');
    // Deux lots d'une même vente ne font qu'une vente (médiane de ses lots).
    const lots = [sale(30, 'A', 1000, 'v1'), sale(30, 'A', 1200, 'v1'), sale(400, 'C', 1000), sale(500, 'D', 1000)];
    expect(computeTrend12m(lots, AS_OF)).toMatchObject({ pct: null, recentSales: 1 });
  });
});
