import type { FxQuote } from './canonical';
import { FrankfurterClient } from './connectors/frankfurter.connector';
import { isoDay } from './normalize';
import type { MarketStore } from './store';
import type { FxRateRecord } from './types';

/** Un taux publié jusqu'à 7 jours avant la date couvre week-ends et jours fériés. */
const MAX_RATE_AGE_DAYS = 7;
/**
 * Deux dates d'une même devise distantes de moins d'un an sont lues dans la
 * même période (≈ 260 taux, une page) ; au-delà, deux périodes.
 */
const PRELOAD_MAX_GAP_DAYS = 365;
const DAY_MS = 86_400_000;
/** `numeric(18, 8)` : un taux relu égal à 5e-9 près est le même taux. */
const RATE_EPSILON = 5e-9;

/** Date (AAAA-MM-JJ) pour laquelle un taux d'une devise sera demandé. */
export interface FxNeed {
  currency: string;
  day: string;
}

function shiftDay(day: string, days: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

/**
 * Périodes à lire par devise : dates triées, regroupées tant que l'écart reste
 * sous {@link PRELOAD_MAX_GAP_DAYS}, chaque période commençant 7 jours avant
 * sa première date (taux de la veille d'un week-end).
 */
export function fxPreloadWindows(needs: readonly FxNeed[]): { currency: string; from: string; to: string }[] {
  const byCurrency = new Map<string, Set<string>>();
  for (const need of needs) {
    const code = need.currency.toUpperCase();
    if (code === 'EUR' || !/^[A-Z]{3}$/.test(code) || !/^\d{4}-\d{2}-\d{2}$/.test(need.day)) continue;
    const days = byCurrency.get(code) ?? new Set<string>();
    days.add(need.day);
    byCurrency.set(code, days);
  }
  const windows: { currency: string; from: string; to: string }[] = [];
  for (const [currency, set] of [...byCurrency.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    const days = [...set].sort();
    let first = days[0];
    let last = days[0];
    for (const day of days.slice(1)) {
      if (Date.parse(day) - Date.parse(last) > PRELOAD_MAX_GAP_DAYS * DAY_MS) {
        windows.push({ currency, from: shiftDay(first, -MAX_RATE_AGE_DAYS), to: last });
        first = day;
      }
      last = day;
    }
    windows.push({ currency, from: shiftDay(first, -MAX_RATE_AGE_DAYS), to: last });
  }
  return windows;
}

/**
 * Conversion en euros au taux BCE du jour de l'observation (1 EUR = x devise).
 * Cherche d'abord `fx_rates`, puis interroge Frankfurter pour la date
 * manquante et stocke le résultat. Cache mémoire par synchronisation.
 *
 * `preload()` lit d'avance les taux stockés des périodes utiles (une requête
 * par devise et par période au lieu d'une par date) : même réponse que
 * `findFxRate` date par date, et `storeRates()` n'écrit que les taux absents
 * ou changés.
 *
 * Repli Frankfurter date par date borné : échéance `deadline` (epoch ms)
 * transmise à chaque appel, et plus aucun appel après un premier échec (API
 * injoignable après ses nouvelles tentatives, ou échéance atteinte) — chaque
 * date coûterait sinon les mêmes tentatives et une synchronisation sous budget
 * serait coupée par la plateforme, laissée `en_cours`.
 */
export class FxService {
  private readonly cache = new Map<string, FxQuote | null>();
  /** Taux stockés lus d'avance, par devise puis par date, et périodes couvertes. */
  private readonly loaded = new Map<string, { windows: { from: string; to: string }[]; rates: Map<string, FxRateRecord> }>();
  /** Repli Frankfurter en échec pendant cette synchronisation : dates sans taux stocké refusées sans nouvel appel. */
  private fallbackUnavailable = false;

  constructor(
    private readonly store: MarketStore,
    private readonly frankfurter: FrankfurterClient,
    private readonly deadline?: number,
  ) {}

  /** Lit d'avance les taux stockés couvrant ces dates (chacune avec ses 7 jours précédents). */
  async preload(needs: readonly FxNeed[]): Promise<void> {
    for (const window of fxPreloadWindows(needs)) {
      const rates = await this.store.loadFxRates(window.currency, window.from, window.to);
      const entry = this.loaded.get(window.currency) ?? { windows: [], rates: new Map<string, FxRateRecord>() };
      for (const rate of rates) entry.rates.set(rate.date, rate);
      entry.windows.push({ from: window.from, to: window.to });
      this.loaded.set(window.currency, entry);
    }
  }

  /**
   * Écrit les taux reçus, sauf ceux déjà stockés à l'identique dans une
   * période lue d'avance (hors période : écrits comme avant). Renvoie le
   * nombre de taux écrits.
   */
  async storeRates(rates: readonly FxRateRecord[]): Promise<number> {
    const fresh = rates.filter((rate) => {
      const entry = this.loaded.get(rate.currency);
      if (!entry?.windows.some((w) => w.from <= rate.date && rate.date <= w.to)) return true;
      const stored = entry.rates.get(rate.date);
      return !stored || Math.abs(stored.ratePerEur - rate.ratePerEur) > RATE_EPSILON || stored.source !== rate.source;
    });
    if (fresh.length) await this.store.upsertFxRates(fresh);
    this.remember(fresh);
    return fresh.length;
  }

  /** Taux (unités de devise pour 1 EUR) applicable à la date, ou null si indisponible. */
  async rateFor(currency: string, at: string | Date): Promise<number | null> {
    return (await this.quoteFor(currency, at))?.ratePerEur ?? null;
  }

  /** Taux applicable avec sa date de publication BCE, ou null si indisponible. */
  async quoteFor(currency: string, at: string | Date): Promise<FxQuote | null> {
    const code = currency.toUpperCase();
    const day = isoDay(at);
    if (code === 'EUR') return { ratePerEur: 1, date: day ?? '', source: 'EUR (aucune conversion)' };
    if (!day) return null;
    const key = `${code}:${day}`;
    if (this.cache.has(key)) return this.cache.get(key) ?? null;

    const preloaded = this.lookup(code, day);
    const stored = preloaded === undefined ? await this.store.findFxRate(code, day, MAX_RATE_AGE_DAYS) : preloaded;
    let quote: FxQuote | null = stored ? { ratePerEur: stored.rate, date: stored.date, source: 'BCE via Frankfurter (fx_rates)' } : null;
    if (quote === null && !this.fallbackUnavailable) {
      try {
        const rates = await this.historical(day, code);
        if (rates.length) await this.store.upsertFxRates(rates);
        this.remember(rates);
        const hit = rates.find((r) => r.currency === code);
        quote = hit ? { ratePerEur: hit.ratePerEur, date: hit.date, source: hit.source } : null;
      } catch {
        quote = null; // Observation refusée avec le motif « taux_change_indisponible ».
      }
    }
    this.cache.set(key, quote);
    return quote;
  }

  /** Taux Frankfurter d'une date ; un échec coupe le repli pour le reste de la synchronisation. */
  private async historical(day: string, code: string): Promise<FxRateRecord[]> {
    try {
      return await this.frankfurter.historical(day, [code], this.deadline);
    } catch (error) {
      this.fallbackUnavailable = true;
      throw error;
    }
  }

  /**
   * Dernier taux lu d'avance dans les 7 jours précédant la date (comme
   * `findFxRate`) ; null si la période est couverte sans taux ; undefined si
   * elle n'a pas été lue (la base est alors interrogée).
   */
  private lookup(currency: string, day: string): { date: string; rate: number } | null | undefined {
    const entry = this.loaded.get(currency);
    const oldest = shiftDay(day, -MAX_RATE_AGE_DAYS);
    if (!entry?.windows.some((w) => w.from <= oldest && day <= w.to)) return undefined;
    for (let offset = 0; offset <= MAX_RATE_AGE_DAYS; offset += 1) {
      const rate = entry.rates.get(shiftDay(day, -offset));
      if (rate) return { date: rate.date, rate: rate.ratePerEur };
    }
    return null;
  }

  /** Taux écrits pendant la synchronisation : visibles des recherches suivantes (comme en base). */
  private remember(rates: readonly FxRateRecord[]): void {
    for (const rate of rates) this.loaded.get(rate.currency)?.rates.set(rate.date, rate);
  }
}
