import { firstAutoSyncRun } from '../../market-data/auto-sync';
import { REALIZED_KINDS } from '../../market-data/contract';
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
 * Attente maximale, cumulée pour tout le processus, de la première
 * synchronisation sur une instance neuve : au-delà, la valorisation part avec
 * ce que le stockage contient déjà (la passe continue en arrière-plan) plutôt
 * que d'épuiser la fonction. L'échéance est partagée par tous les appels qui
 * attendent la même passe : une cave de N bouteilles valorisées l'une après
 * l'autre attend au plus 25 s au total, pas N × 25 s.
 */
export const FIRST_SYNC_WAIT_MS = 25_000;

/** Échéance d'attente de chaque passe, fixée au premier appel qui l'attend. */
const firstSyncDeadlines = new WeakMap<object, number>();

/**
 * Source « observations en mémoire » : sans Supabase, les ventes conclues
 * synchronisées dans le stockage mémoire du processus (données de marché en
 * mode `memoire`, instance de `getMarketDataServices()`) alimentent la
 * valorisation des caves, comme `SupabaseObservationsSource` le fait depuis
 * la base. Mêmes règles : natures `REALIZED_KINDS` sur 36 mois, observations
 * exclues ignorées, appariement prudent (nom exact, ou similarité trigramme
 * au-dessus du seuil avec une marge sur le second candidat). Prix marchands
 * et annonces n'en font jamais partie.
 *
 * Instance neuve (stockage vide) : la première passe de la synchronisation
 * automatique est attendue, dans la limite de `FIRST_SYNC_WAIT_MS`, pour que
 * tableau de bord, scan et valorisation ne répondent pas « données
 * insuffisantes » avant tout appel aux routes /market (#193).
 */
export class MemoryObservationsSource implements MarketSource {
  readonly name = 'observations-memoire';

  constructor(
    private readonly services: () => Pick<MarketDataServices, 'mode' | 'store'> = getMarketDataServices,
    private readonly now: () => number = Date.now,
    private readonly firstSync: () => Promise<unknown> | null = firstAutoSyncRun,
    private readonly firstSyncWaitMs: number = FIRST_SYNC_WAIT_MS,
  ) {}

  /** Attend la première synchronisation (échéance partagée) ; ne rejette jamais. */
  private async awaitFirstSync(): Promise<void> {
    const pass = this.firstSync();
    if (!pass) return;
    // Horloge réelle (et non `this.now`, figée dans les tests) : c'est une durée d'attente.
    let deadline = firstSyncDeadlines.get(pass);
    if (deadline === undefined) {
      deadline = Date.now() + this.firstSyncWaitMs;
      firstSyncDeadlines.set(pass, deadline);
    }
    const remaining = deadline - Date.now();
    if (remaining <= 0) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<void>((resolve) => {
      timer = setTimeout(resolve, remaining);
    });
    try {
      await Promise.race([pass.catch(() => undefined), timeout]);
    } finally {
      clearTimeout(timer);
    }
  }

  async findComparables(query: ComparableQuery): Promise<ComparableSale[]> {
    const wanted = normalizeWineName(query.nom);
    if (!wanted || !/^(\d{4}|NV)$/.test(query.millesime)) return [];
    const { mode, store } = this.services();
    if (mode !== 'memoire' || !(store instanceof MemoryMarketStore)) return [];
    if (store.observations.length === 0) await this.awaitFirstSync();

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
