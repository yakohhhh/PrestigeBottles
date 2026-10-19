import type { FxQuote } from './canonical';
import { FrankfurterClient } from './connectors/frankfurter.connector';
import { isoDay } from './normalize';
import type { MarketStore } from './store';

/** Un taux publié jusqu'à 7 jours avant la date couvre week-ends et jours fériés. */
const MAX_RATE_AGE_DAYS = 7;

/**
 * Conversion en euros au taux BCE du jour de l'observation (1 EUR = x devise).
 * Cherche d'abord `fx_rates`, puis interroge Frankfurter pour la date
 * manquante et stocke le résultat. Cache mémoire par synchronisation.
 */
export class FxService {
  private readonly cache = new Map<string, FxQuote | null>();

  constructor(
    private readonly store: MarketStore,
    private readonly frankfurter: FrankfurterClient,
  ) {}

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

    const stored = await this.store.findFxRate(code, day, MAX_RATE_AGE_DAYS);
    let quote: FxQuote | null = stored ? { ratePerEur: stored.rate, date: stored.date, source: 'BCE via Frankfurter (fx_rates)' } : null;
    if (quote === null) {
      try {
        const rates = await this.frankfurter.historical(day, [code]);
        if (rates.length) await this.store.upsertFxRates(rates);
        const hit = rates.find((r) => r.currency === code);
        quote = hit ? { ratePerEur: hit.ratePerEur, date: hit.date, source: hit.source } : null;
      } catch {
        quote = null; // Observation refusée avec le motif « taux_change_indisponible ».
      }
    }
    this.cache.set(key, quote);
    return quote;
  }
}
