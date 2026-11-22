import { REALIZED_KINDS } from '../../market-data/contract';
import { agingMentionCompatible, agingMentionOf } from '../../market-data/aging-mention';
import { getMarketDataServices, type MarketDataServices } from '../../market-data/create-services';
import { FUZZY_MATCH_MARGIN, FUZZY_MATCH_THRESHOLD } from '../../market-data/matcher';
import { MemoryMarketStore } from '../../market-data/memory-store';
import { sourceName } from '../../market-data/registry';
import { realizedPriceEur, REALIZED_LOOKBACK_DAYS } from '../../market-data/summary';
import { BOTTLE_FORMATS, type BottleFormat, type ComparableQuery, type ComparableSale, type MarketSource } from '../market-source.interface';
import { normalizeWineName } from '../wine-name';

const MAX_COMPARABLES = 100;
const REALIZED = new Set<string>(REALIZED_KINDS);

/**
 * Source « observations en mémoire » : sans Supabase, les ventes conclues
 * synchronisées dans le stockage mémoire du processus (données de marché en
 * mode `memoire`, instance de `getMarketDataServices()`) alimentent la
 * valorisation des caves, comme `SupabaseObservationsSource` le fait depuis
 * la base. Mêmes règles : natures `REALIZED_KINDS` sur 36 mois, observations
 * exclues ignorées, appariement prudent (nom exact, ou similarité trigramme
 * au-dessus du seuil avec une marge sur le second candidat). Prix marchands
 * et annonces n'en font jamais partie.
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

    // Même filtre que SupabaseObservationsSource : une Reserva n'est jamais rattachée à une Gran Reserva (#196).
    const hits = (await store.searchWines(wanted, 5)).filter((hit) => agingMentionCompatible(wanted, agingMentionOf(hit.wineName)));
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

    const since = new Date(this.now() - REALIZED_LOOKBACK_DAYS * 86_400_000).toISOString();
    const observations = (await store.loadObservations([vintage.id]))
      .filter((o) => REALIZED.has(o.kind) && String(o.observedAt) >= since)
      .sort((a, b) => String(b.observedAt).localeCompare(String(a.observedAt)))
      .slice(0, MAX_COMPARABLES);

    return observations.map((o) => {
      const format = o.format in BOTTLE_FORMATS ? (o.format as BottleFormat) : 'bouteille';
      return {
        source: sourceName(o.sourceId),
        wine: wanted,
        millesime: query.millesime,
        priceEur: realizedPriceEur(o),
        saleDate: String(o.observedAt).slice(0, 10),
        format,
        ...(o.provenance ? { provenance: o.provenance } : {}),
        reference: o.externalRef ?? o.id,
      };
    });
  }
}
