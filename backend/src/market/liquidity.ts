/**
 * Liquidité et tendance d'un vin × millésime (#258) : une seule définition,
 * calculée sur les ventes conclues retenues par la cote (`computeCote`, 36
 * mois, ventes distinctes, licences et prix hors taxes exclus). Elle sert à
 * la fiche bouteille, au tableau de bord, à la page Liquidité, aux alertes,
 * aux recommandations, au rapport et à la page Marché. Aucune valeur saisie
 * par le propriétaire n'y entre : sous le minimum de ventes de la cote
 * (`COTE_MIN_DISTINCT_SALES`), la donnée est inconnue (null), jamais inventée.
 */
import { liquidityLevel, type LiquidityLevel } from '../shared/liquidity-levels';
import { COTE_LOOKBACK_DAYS, COTE_MIN_DISTINCT_SALES, median } from './cote';
import { say } from '../common/lang';

export { LIQUIDITY_HIGH, LIQUIDITY_MEDIUM, liquidityLevel, type LiquidityLevel } from '../shared/liquidity-levels';

/** Vente retenue par la cote, réduite à ce qu'il faut pour la liquidité et la tendance. */
export interface LiquiditySale {
  /** Vente distincte (`saleKeyOf`) : ses lots ne comptent qu'une fois. */
  saleKey: string;
  /** Maison de ventes ou plateforme (`houseOf`). */
  house: string;
  /** Jour de la vente (AAAA-MM-JJ). */
  day: string;
  /** Prix net comparable du lot, équivalent 75 cl. */
  priceEur75cl: number;
}

/** Ventes distinctes sur 36 mois qui donnent la composante « volume » maximale (une par trimestre). */
export const LIQUIDITY_VOLUME_SALES = 12;
/** Maisons distinctes qui donnent la composante « maisons » maximale. */
export const LIQUIDITY_HOUSES = 4;
/** Ventes distinctes minimales dans chaque période de 12 mois pour publier une tendance. */
export const MIN_TREND_SALES = 2;

export interface MarketLiquidity {
  /** Score 0-100 ; null sous `COTE_MIN_DISTINCT_SALES` (3) ventes distinctes conclues sur 36 mois (inconnue, jamais 0). */
  score: number | null;
  level: LiquidityLevel | null;
  /** Ventes distinctes conclues sur 36 mois. */
  salesCount: number;
  /** Maisons de ventes ou plateformes distinctes. */
  housesCount: number;
  /** Délai moyen entre deux ventes : jours écoulés depuis la plus ancienne ÷ nombre de ventes ; null sous 3 ventes. */
  averageIntervalDays: number | null;
  lastSaleDay: string | null;
  /** Fenêtre d'observation, en jours (36 mois). */
  lookbackDays: number;
  /** Phrase qui explique le score. */
  explanation: string;
}

export interface MarketTrend {
  /** Variation de la médiane des ventes, 12 derniers mois vs 12 précédents (%) ; null si trop peu de ventes. */
  pct: number | null;
  recentSales: number;
  priorSales: number;
  explanation: string;
}

const DAY = 86_400_000;

function dayTime(day: string): number {
  return Date.parse(`${day.slice(0, 10)}T00:00:00Z`);
}

function asOfDayTime(asOf: Date | string): number {
  const iso = typeof asOf === 'string' ? asOf : asOf.toISOString();
  return dayTime(iso);
}

function plural(count: number, singular: string, pluralForm = `${singular}s`): string {
  return `${count} ${count > 1 ? pluralForm : singular}`;
}

function formatDay(day: string): string {
  const [year, month, date] = day.slice(0, 10).split('-');
  return `${date}/${month}/${year}`;
}

/** « 3 ventes distinctes » / « 3 ventas distintas » dans la langue de la requête (#203). */
function distinctSales(count: number): string {
  return say(plural(count, 'vente distincte', 'ventes distinctes'), plural(count, 'venta distinta', 'ventas distintas'));
}

/** Composante « fréquence » (sur 30) selon le délai moyen entre deux ventes. */
function frequencyPoints(averageIntervalDays: number): number {
  if (averageIntervalDays <= 30) return 30;
  if (averageIntervalDays <= 90) return 22;
  if (averageIntervalDays <= 180) return 15;
  if (averageIntervalDays <= 365) return 8;
  return 0;
}

/** Liquidité inconnue : aucune vente conclue sur 36 mois. */
export const UNKNOWN_LIQUIDITY: MarketLiquidity = {
  score: null,
  level: null,
  salesCount: 0,
  housesCount: 0,
  averageIntervalDays: null,
  lastSaleDay: null,
  lookbackDays: COTE_LOOKBACK_DAYS,
  // Accesseur : texte dans la langue de la requête qui le sérialise (#203).
  get explanation() {
    return say(
      'Aucune vente conclue connue sur 36 mois : liquidité inconnue.',
      'Ninguna venta cerrada conocida en 36 meses: liquidez desconocida.',
    );
  },
};

/** Tendance inconnue : aucune vente conclue sur 24 mois. */
export const UNKNOWN_TREND: MarketTrend = {
  pct: null,
  recentSales: 0,
  priorSales: 0,
  get explanation() {
    return say(
      `Tendance non calculée : aucune vente conclue sur 24 mois (minimum ${MIN_TREND_SALES} dans chaque période de 12 mois).`,
      `Tendencia no calculada: ninguna venta cerrada en 24 meses (mínimo ${MIN_TREND_SALES} en cada periodo de 12 meses).`,
    );
  },
};

function withheldExplanation(): string {
  return say(
    'Rapprochement à confirmer : les ventes du vin proposé ne sont pas attribuées à cette bouteille.',
    'Correspondencia pendiente de confirmar: las ventas del vino propuesto no se atribuyen a esta botella.',
  );
}

/**
 * Liquidité retenue (#254) : rapprochement à confirmer ou infirmé. Le vin
 * proposé peut avoir des ventes, mais elles ne disent rien de la bouteille.
 */
export const WITHHELD_LIQUIDITY: MarketLiquidity = {
  score: null,
  level: null,
  salesCount: 0,
  housesCount: 0,
  averageIntervalDays: null,
  lastSaleDay: null,
  lookbackDays: COTE_LOOKBACK_DAYS,
  get explanation() {
    return withheldExplanation();
  },
};

/** Tendance retenue (#254) : rapprochement à confirmer ou infirmé. */
export const WITHHELD_TREND: MarketTrend = {
  pct: null,
  recentSales: 0,
  priorSales: 0,
  get explanation() {
    return withheldExplanation();
  },
};

/**
 * Score de liquidité 0-100 sur 36 mois, en trois composantes lisibles :
 * - volume (≤ 50) : 50 × min(1, ventes distinctes / 12) ;
 * - maisons (≤ 20) : 20 × min(1, maisons distinctes / 4) ;
 * - fréquence (≤ 30) : délai moyen ≤ 30 j → 30, ≤ 90 → 22, ≤ 180 → 15, ≤ 365 → 8, au-delà 0.
 * Le délai moyen se mesure jusqu'à la date du calcul : un vin vendu il y a
 * deux ans et plus depuis n'est pas « liquide ». Sous `COTE_MIN_DISTINCT_SALES`
 * (3) ventes distinctes, comme la cote, le score vaut null : avec une ou deux
 * ventes, le délai moyen serait inventé (une seule vente récente vaudrait la
 * fréquence maximale) et le score ne croîtrait plus avec le nombre de ventes.
 */
export function computeLiquidity(sales: readonly LiquiditySale[], asOf: Date | string): MarketLiquidity {
  const now = asOfDayTime(asOf);
  const inWindow = sales.filter((sale) => {
    const time = dayTime(sale.day);
    return Number.isFinite(time) && time <= now && (now - time) / DAY <= COTE_LOOKBACK_DAYS;
  });
  const days = new Map<string, string>();
  for (const sale of inWindow) {
    const known = days.get(sale.saleKey);
    if (!known || sale.day < known) days.set(sale.saleKey, sale.day.slice(0, 10));
  }
  const salesCount = days.size;
  if (salesCount === 0) return UNKNOWN_LIQUIDITY;
  const housesCount = new Set(inWindow.map((sale) => sale.house)).size;
  const sorted = [...days.values()].sort();
  const oldest = sorted[0];
  const lastSaleDay = sorted[sorted.length - 1];
  if (salesCount < COTE_MIN_DISTINCT_SALES) {
    return {
      score: null,
      level: null,
      salesCount,
      housesCount,
      averageIntervalDays: null,
      lastSaleDay,
      lookbackDays: COTE_LOOKBACK_DAYS,
      explanation: say(
        `Données insuffisantes : ${distinctSales(salesCount)} sur 36 mois ` +
          `(minimum ${COTE_MIN_DISTINCT_SALES}) : liquidité non calculée.`,
        `Datos insuficientes: ${distinctSales(salesCount)} en 36 meses ` +
          `(mínimo ${COTE_MIN_DISTINCT_SALES}): liquidez no calculada.`,
      ),
    };
  }
  const averageIntervalDays = Math.max(1, Math.round((now - dayTime(oldest)) / DAY / salesCount));
  const volume = 50 * Math.min(1, salesCount / LIQUIDITY_VOLUME_SALES);
  const houses = 20 * Math.min(1, housesCount / LIQUIDITY_HOUSES);
  const score = Math.round(volume + houses + frequencyPoints(averageIntervalDays));
  return {
    score,
    level: liquidityLevel(score),
    salesCount,
    housesCount,
    averageIntervalDays,
    lastSaleDay,
    lookbackDays: COTE_LOOKBACK_DAYS,
    explanation: say(
      `${distinctSales(salesCount)} sur 36 mois, ` +
        `${plural(housesCount, 'maison', 'maisons')} de ventes, ` +
        `une vente tous les ${averageIntervalDays} jours en moyenne (dernière le ${formatDay(lastSaleDay)}).`,
      `${distinctSales(salesCount)} en 36 meses, ` +
        `${plural(housesCount, 'casa', 'casas')} de subastas, ` +
        `una venta cada ${averageIntervalDays} días de media (la última el ${formatDay(lastSaleDay)}).`,
    ),
  };
}

/**
 * Tendance 12 mois : médiane des ventes distinctes (médiane de leurs lots,
 * équivalent 75 cl) des 12 derniers mois vs les 12 mois précédents, en %.
 * Null sans au moins `MIN_TREND_SALES` ventes distinctes dans chaque période :
 * l'écran affiche alors « — », jamais une tendance saisie.
 */
export function computeTrend12m(sales: readonly LiquiditySale[], asOf: Date | string): MarketTrend {
  const now = asOfDayTime(asOf);
  const bySale = new Map<string, { day: string; prices: number[] }>();
  for (const sale of sales) {
    const time = dayTime(sale.day);
    if (!Number.isFinite(time) || time > now || !(sale.priceEur75cl > 0)) continue;
    const entry = bySale.get(sale.saleKey) ?? { day: sale.day.slice(0, 10), prices: [] };
    if (sale.day < entry.day) entry.day = sale.day.slice(0, 10);
    entry.prices.push(sale.priceEur75cl);
    bySale.set(sale.saleKey, entry);
  }
  const recent: number[] = [];
  const prior: number[] = [];
  for (const { day, prices } of bySale.values()) {
    const age = (now - dayTime(day)) / DAY;
    if (age <= 365) recent.push(median(prices)!);
    else if (age <= 730) prior.push(median(prices)!);
  }
  const counts = say(
    `${distinctSales(recent.length)} sur les 12 derniers mois, ${prior.length} sur les 12 précédents`,
    `${distinctSales(recent.length)} en los últimos 12 meses, ${prior.length} en los 12 anteriores`,
  );
  if (recent.length < MIN_TREND_SALES || prior.length < MIN_TREND_SALES) {
    return {
      pct: null,
      recentSales: recent.length,
      priorSales: prior.length,
      explanation: say(
        `Tendance non calculée : ${counts} (minimum ${MIN_TREND_SALES} dans chaque période).`,
        `Tendencia no calculada: ${counts} (mínimo ${MIN_TREND_SALES} en cada periodo).`,
      ),
    };
  }
  const recentMedian = median(recent)!;
  const priorMedian = median(prior)!;
  const pct = priorMedian > 0 ? Math.round((recentMedian / priorMedian - 1) * 10_000) / 100 : null;
  return {
    pct,
    recentSales: recent.length,
    priorSales: prior.length,
    explanation:
      pct === null
        ? say(`Tendance non calculée : ${counts}.`, `Tendencia no calculada: ${counts}.`)
        : say(
          `Médiane des ventes des 12 derniers mois vs les 12 précédents (${counts}).`,
          `Mediana de las ventas de los últimos 12 meses frente a los 12 anteriores (${counts}).`,
        ),
  };
}
