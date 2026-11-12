import { REALIZED_KINDS } from '../../market-data/contract';
import { getMarketDataServices, type MarketDataServices } from '../../market-data/create-services';
import { chooseEngineWine, ENGINE_SEARCH_LIMIT } from '../../market-data/matcher';
import { MemoryMarketStore } from '../../market-data/memory-store';
import { sourceName } from '../../market-data/registry';
import { realizedPriceEur, REALIZED_LOOKBACK_DAYS } from '../../market-data/summary';
import {
  BOTTLE_FORMATS,
  type BottleFormat,
  type ComparableQuery,
  type ComparableSale,
  type EngineWineMatch,
  type MarketSource,
} from '../market-source.interface';
import { normalizeWineName } from '../wine-name';

const MAX_COMPARABLES = 100;
const REALIZED = new Set<string>(REALIZED_KINDS);

/**
 * Source « observations en mémoire » : sans Supabase, les ventes conclues
 * synchronisées dans le stockage mémoire du processus (données de marché en
 * mode `memoire`, instance de `getMarketDataServices()`) alimentent la
 * valorisation des caves, comme `SupabaseObservationsSource` le fait depuis
 * la base. Mêmes règles : natures `REALIZED_KINDS` sur 36 mois, observations
 * exclues ignorées, même appariement prudent (`chooseEngineWine` : nom ou
 * alias exact, sinon similarité trigramme au-dessus du seuil avec une marge
 * sur le second candidat, jamais le vin voisin). Prix marchands et annonces
 * n'en font jamais partie.
 */
export class MemoryObservationsSource implements MarketSource {
  readonly name = 'observations-memoire';

  constructor(
    private readonly services: () => Pick<MarketDataServices, 'mode' | 'store'> = getMarketDataServices,
    private readonly now: () => number = Date.now,
  ) {}

  /** Millésime du référentiel retenu pour la bouteille (celui dont les ventes sont lues). */
  async matchWine(query: ComparableQuery): Promise<EngineWineMatch | null> {
    return (await this.resolve(query))?.match ?? null;
  }

  async findComparables(query: ComparableQuery): Promise<ComparableSale[]> {
    const resolved = await this.resolve(query);
    if (!resolved) return [];
    const { store, match } = resolved;
    const wanted = normalizeWineName(query.nom);

    const since = new Date(this.now() - REALIZED_LOOKBACK_DAYS * 86_400_000).toISOString();
    const observations = (await store.loadObservations([match.wineVintageId]))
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

  private async resolve(query: ComparableQuery): Promise<{ store: MemoryMarketStore; match: EngineWineMatch } | null> {
    const wanted = normalizeWineName(query.nom);
    if (!wanted || !/^(\d{4}|NV)$/.test(query.millesime)) return null;
    const { mode, store } = this.services();
    if (mode !== 'memoire' || !(store instanceof MemoryMarketStore)) return null;

    const hits = (await store.searchWines(wanted, ENGINE_SEARCH_LIMIT)).map((hit) => ({
      ...hit,
      aliases: store.wines.find((wine) => wine.wineId === hit.wineId)?.aliases ?? [],
    }));
    const choice = chooseEngineWine(query.nom, hits);
    if (!choice) return null;

    const vintage = store.wines.find((wine) => wine.wineId === choice.hit.wineId)?.vintages.find((v) => v.vintage === query.millesime);
    if (!vintage) return null;
    return {
      store,
      match: {
        wineId: choice.hit.wineId,
        wineVintageId: vintage.id,
        wineName: choice.hit.wineName,
        vintage: query.millesime,
        method: choice.method,
        confidence: choice.confidence,
      },
    };
  }
}
