import { describe, expect, it } from 'vitest';
import {
  computeLiquidity,
  computeTrend12m,
  liquidityLevel,
  UNKNOWN_LIQUIDITY,
  UNKNOWN_TREND,
  WITHHELD_LIQUIDITY,
  WITHHELD_TREND,
  type LiquiditySale,
} from './liquidity';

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

    // 3 ventes, 2 maisons, la plus ancienne à 600 j : délai 200 j → 12,5 + 10 + 8 = 31.
    expect(computeLiquidity([sale(600), sale(300, "Sotheby's"), sale(10)], AS_OF).score).toBe(31);
  });

  it('non calculée (null) sous 3 ventes distinctes, comme la cote : ventes, maisons et dernière vente conservées', () => {
    // Une vente hier : la fréquence serait inventée (30 points pour un délai « d'un jour »).
    const one = computeLiquidity([sale(1)], AS_OF);
    expect(one).toMatchObject({ score: null, level: null, salesCount: 1, housesCount: 1, averageIntervalDays: null, lastSaleDay: day(1) });
    expect(one.explanation).toBe('Données insuffisantes : 1 vente distincte sur 36 mois (minimum 3) : liquidité non calculée.');

    const two = computeLiquidity([sale(40), sale(5, "Sotheby's")], AS_OF);
    expect(two).toMatchObject({ score: null, level: null, salesCount: 2, housesCount: 2, averageIntervalDays: null, lastSaleDay: day(5) });
    expect(two.explanation).toBe('Données insuffisantes : 2 ventes distinctes sur 36 mois (minimum 3) : liquidité non calculée.');

    // Les lots d'une même vente ne font qu'une vente : toujours sous le minimum.
    const lots = [sale(10, 'A', 900, 'v1'), sale(10, 'A', 950, 'v1'), sale(10, 'A', 990, 'v1'), sale(20, 'B')];
    expect(computeLiquidity(lots, AS_OF)).toMatchObject({ score: null, salesCount: 2 });
  });

  it('monotone : 3 ventes ne valent jamais moins que 1 ou 2 ; une vente de plus dans la période ne fait pas baisser le score', () => {
    // Le cas relevé en revue : 1 vente à J-1 valait 39, plus que 3 ventes dans 3 maisons (36).
    expect(computeLiquidity([sale(1)], AS_OF).score).toBeNull();
    expect(computeLiquidity([sale(600, 'A'), sale(300, 'B'), sale(10, 'C')], AS_OF).score).toBe(36);

    const houses = ['A', 'B', 'C', 'D', 'E'];
    for (const span of [20, 200, 700, 1000]) {
      const sales: LiquiditySale[] = [sale(span, 'A')];
      let previous: number | null = null;
      for (let n = 2; n <= 14; n++) {
        sales.push(sale(Math.floor((span * (n - 1)) / 14), houses[n % houses.length]));
        const { score } = computeLiquidity(sales, AS_OF);
        if (n < 3) {
          expect(score).toBeNull();
          continue;
        }
        expect(score).not.toBeNull();
        if (previous !== null) expect(score!).toBeGreaterThanOrEqual(previous);
        previous = score;
      }
    }
  });

  it('les lots d\'une même vente ne comptent qu\'une fois ; le délai court jusqu\'à aujourd\'hui', () => {
    const sameSale = [sale(100, "Christie's", 900, 'vente-1'), sale(100, "Christie's", 950, 'vente-1'), sale(90), sale(80)];
    expect(computeLiquidity(sameSale, AS_OF)).toMatchObject({ salesCount: 3, averageIntervalDays: 33 });
    // Trois ventes rapprochées mais il y a trois ans : délai moyen d'un an, pas « liquide ».
    const stale = computeLiquidity([sale(1095), sale(1090), sale(1085)], AS_OF);
    expect(stale.averageIntervalDays).toBe(365);
    expect(stale.level).toBe('basse');
  });

  it('explication lisible : ventes, maisons, délai moyen, dernière vente', () => {
    const liquidity = computeLiquidity([sale(400), sale(200, "Sotheby's"), sale(30)], AS_OF);
    expect(liquidity.explanation).toBe(
      `3 ventes distinctes sur 36 mois, 2 maisons de ventes, une vente tous les 133 jours en moyenne (dernière le ${day(30).split('-').reverse().join('/')}).`,
    );
  });

  it('rapprochement à confirmer : inconnues, sans prétendre qu\'aucune vente n\'existe', () => {
    for (const withheld of [WITHHELD_LIQUIDITY.explanation, WITHHELD_TREND.explanation]) {
      expect(withheld).toBe('Rapprochement à confirmer : les ventes du vin proposé ne sont pas attribuées à cette bouteille.');
    }
    expect(WITHHELD_LIQUIDITY).toMatchObject({ score: null, level: null, salesCount: 0 });
    expect(WITHHELD_TREND).toMatchObject({ pct: null });
    expect(WITHHELD_LIQUIDITY.explanation).not.toBe(UNKNOWN_LIQUIDITY.explanation);
    expect(WITHHELD_TREND.explanation).not.toBe(UNKNOWN_TREND.explanation);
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
