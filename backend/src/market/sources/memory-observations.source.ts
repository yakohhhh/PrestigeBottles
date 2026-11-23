import { firstAutoSyncRun } from '../../market-data/auto-sync';
import { REALIZED_KINDS } from '../../market-data/contract';
import { getMarketDataServices, type MarketDataServices } from '../../market-data/create-services';
import { chooseEngineWine, ENGINE_SEARCH_LIMIT } from '../../market-data/matcher';
import { MemoryMarketStore } from '../../market-data/memory-store';
import { REALIZED_LOOKBACK_DAYS } from '../../market-data/summary';
import type { ComparableQuery, ComparableSale, EngineWineMatch, MarketSource } from '../market-source.interface';
import { normalizeWineName } from '../wine-name';
import { comparableFromObservation } from './observation-comparable';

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
/** Marge sur la fenêtre de 36 mois : le calcul de la cote applique la fenêtre exacte, au jour près. */
const WINDOW_MARGIN_DAYS = 2;

/**
 * Source « observations en mémoire » : sans Supabase, les ventes conclues
 * synchronisées dans le stockage mémoire du processus (données de marché en
 * mode `memoire`, instance de `getMarketDataServices()`) alimentent la
 * valorisation des caves, comme `SupabaseObservationsSource` le fait depuis
 * la base. Mêmes règles : natures `REALIZED_KINDS` sur 36 mois, observations
 * exclues ignorées, même appariement prudent (`chooseEngineWine` : nom ou
 * alias exact, sinon similarité trigramme au-dessus du seuil avec une marge
 * sur le second candidat, jamais le vin voisin). Prix marchands et annonces
 * n'en font jamais partie. Aucun plafond de nombre de ventes : la cote d'une
 * cave est celle de la synthèse de marché (#194), qui lit toutes les
 * observations du millésime.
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

  /** Millésime du référentiel retenu pour la bouteille (celui dont les ventes sont lues). */
  async matchWine(query: ComparableQuery): Promise<EngineWineMatch | null> {
    return (await this.resolve(query))?.match ?? null;
  }

  async findComparables(query: ComparableQuery): Promise<ComparableSale[]> {
    const resolved = await this.resolve(query);
    if (!resolved) return [];
    const { store, match } = resolved;
    const wanted = normalizeWineName(query.nom);

    const since = new Date(this.now() - (REALIZED_LOOKBACK_DAYS + WINDOW_MARGIN_DAYS) * 86_400_000).toISOString();
    return (await store.loadObservations([match.wineVintageId]))
      .filter((o) => REALIZED.has(o.kind) && String(o.observedAt) >= since)
      .sort((a, b) => String(b.observedAt).localeCompare(String(a.observedAt)) || a.id.localeCompare(b.id))
      .map((o) => comparableFromObservation(o, wanted, query.millesime));
  }

  private async resolve(query: ComparableQuery): Promise<{ store: MemoryMarketStore; match: EngineWineMatch } | null> {
    const wanted = normalizeWineName(query.nom);
    if (!wanted || !/^(\d{4}|NV)$/.test(query.millesime)) return null;
    const { mode, store } = this.services();
    if (mode !== 'memoire' || !(store instanceof MemoryMarketStore)) return null;
    if (store.observations.length === 0) await this.awaitFirstSync();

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
