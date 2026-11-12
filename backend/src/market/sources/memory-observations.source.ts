import { REALIZED_KINDS } from '../../market-data/contract';
import { getMarketDataServices, type MarketDataServices } from '../../market-data/create-services';
import { FUZZY_MATCH_MARGIN, FUZZY_MATCH_THRESHOLD } from '../../market-data/matcher';
import { MemoryMarketStore } from '../../market-data/memory-store';
import { REALIZED_LOOKBACK_DAYS } from '../../market-data/summary';
import type { ComparableQuery, ComparableSale, MarketSource } from '../market-source.interface';
import { normalizeWineName } from '../wine-name';
import { comparableFromObservation } from './observation-comparable';

const REALIZED = new Set<string>(REALIZED_KINDS);
/** Marge sur la fenêtre de 36 mois : le calcul de la cote applique la fenêtre exacte, au jour près. */
const WINDOW_MARGIN_DAYS = 2;

/**
 * Source « observations en mémoire » : sans Supabase, les ventes conclues
 * synchronisées dans le stockage mémoire du processus (données de marché en
 * mode `memoire`, instance de `getMarketDataServices()`) alimentent la
 * valorisation des caves, comme `SupabaseObservationsSource` le fait depuis
 * la base. Mêmes règles : natures `REALIZED_KINDS` sur 36 mois, observations
 * exclues ignorées, appariement prudent (nom exact, ou similarité trigramme
 * au-dessus du seuil avec une marge sur le second candidat). Prix marchands
 * et annonces n'en font jamais partie. Aucun plafond de nombre de ventes :
 * la cote d'une cave est celle de la synthèse de marché (#194), qui lit
 * toutes les observations du millésime.
 */
export class MemoryObservationsSource implements MarketSource {
  readonly name = 'observations-memoire';

  constructor(
    private readonly services: () => Pick<MarketDataServices, 'mode' | 'store'> = getMarketDataServices,
    private readonly now: () => number = Date.now,
  ) {}

  async findComparables(query: ComparableQuery): Promise<ComparableSale[]> {
    const wanted = normalizeWineName(query.nom);
    if (!wanted || !/^(\d{4}|NV)$/.test(query.millesime)) return [];
    const { mode, store } = this.services();
    if (mode !== 'memoire' || !(store instanceof MemoryMarketStore)) return [];

    const hits = await store.searchWines(wanted, 5);
    const exact = hits.find((hit) => normalizeWineName(hit.wineName) === wanted);
    const [first, second] = hits;
    const chosen =
      exact ??
      (first && first.similarity >= FUZZY_MATCH_THRESHOLD && (!second || first.similarity - second.similarity >= FUZZY_MATCH_MARGIN)
        ? first
        : undefined);
    if (!chosen) return [];

    const vintage = store.wines.find((wine) => wine.wineId === chosen.wineId)?.vintages.find((v) => v.vintage === query.millesime);
    if (!vintage) return [];

    const since = new Date(this.now() - (REALIZED_LOOKBACK_DAYS + WINDOW_MARGIN_DAYS) * 86_400_000).toISOString();
    return (await store.loadObservations([vintage.id]))
      .filter((o) => REALIZED.has(o.kind) && String(o.observedAt) >= since)
      .sort((a, b) => String(b.observedAt).localeCompare(String(a.observedAt)) || a.id.localeCompare(b.id))
      .map((o) => comparableFromObservation(o, wanted, query.millesime));
  }
}
