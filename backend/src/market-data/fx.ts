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
  private readonly cache = new Map<string, number | null>();

  constructor(
    private readonly store: MarketStore,
    private readonly frankfurter: FrankfurterClient,
  ) {}

  /** Taux (unités de devise pour 1 EUR) applicable à la date, ou null si indisponible. */
  async rateFor(currency: string, at: string | Date): Promise<number | null> {
    const code = currency.toUpperCase();
    if (code === 'EUR') return 1;
    const day = isoDay(at);
    if (!day) return null;
    const key = `${code}:${day}`;
    if (this.cache.has(key)) return this.cache.get(key) ?? null;

    let rate = (await this.store.findFxRate(code, day, MAX_RATE_AGE_DAYS))?.rate ?? null;
    if (rate === null) {
      try {
        const rates = await this.frankfurter.historical(day, [code]);
        if (rates.length) await this.store.upsertFxRates(rates);
        rate = rates.find((r) => r.currency === code)?.ratePerEur ?? null;
      } catch {
        rate = null; // Observation refusée avec le motif « taux_change_indisponible ».
      }
    }
    this.cache.set(key, rate);
    return rate;
  }
}
