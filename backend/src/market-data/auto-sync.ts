import type { MarketStorage, SyncRunSummary } from './contract';
import { envInt, envValue } from './env';
import { safeErrorMessage } from './http';
import type { MarketSyncService } from './market-sync.service';

/**
 * Synchronisation automatique dans le processus serveur (Nest, ou Next
 * embarqué dès la construction du backend) : une première passe peu après le
 * démarrage — ou tout de suite si une valorisation l'attend
 * (`firstAutoSyncRun`) —, puis toutes les `MARKET_AUTO_SYNC_MINUTES` minutes.
 *
 * - Défaut : 60 min en mode mémoire et en développement ; désactivée en
 *   production avec Supabase (la planification reste à la route cron).
 * - `MARKET_AUTO_SYNC_MINUTES=0` la désactive partout.
 * - Jamais pendant les tests ni pendant `next build` ; jamais deux passes
 *   simultanées dans le même processus ; ne bloque aucune requête.
 */

/** Budget d'une passe automatique (hors fonction serverless : plus large que le cron). */
export const DEFAULT_AUTO_SYNC_BUDGET_MS = 240_000;
export const DEFAULT_AUTO_SYNC_DELAY_MS = 3_000;

interface AutoSyncState {
  started: boolean;
  running: boolean;
  origin: string | null;
  firstTimer: ReturnType<typeof setTimeout> | null;
  interval: ReturnType<typeof setInterval> | null;
  lastRun: Promise<SyncRunSummary[] | null> | null;
  /** Première passe, une fois partie (minuterie ou `firstAutoSyncRun`). */
  firstRun: Promise<SyncRunSummary[] | null> | null;
  /** Lance la première passe sans attendre le délai ; null hors programmation. */
  startFirstRun: (() => Promise<SyncRunSummary[] | null>) | null;
}

const STATE_KEY = '__pbMarketAutoSync';

function state(): AutoSyncState {
  const holder = globalThis as typeof globalThis & { [STATE_KEY]?: AutoSyncState };
  holder[STATE_KEY] ??= {
    started: false,
    running: false,
    origin: null,
    firstTimer: null,
    interval: null,
    lastRun: null,
    firstRun: null,
    startFirstRun: null,
  };
  return holder[STATE_KEY];
}

/** Raison d'empêchement (tests, build Next), sinon null. */
export function autoSyncBlockedReason(): string | null {
  if (envValue('NODE_ENV') === 'test' || envValue('VITEST')) return 'tests';
  if (envValue('NEXT_PHASE') === 'phase-production-build') return 'build';
  return null;
}

/** Intervalle en minutes (0 = désactivée) selon le mode de stockage et l'environnement. */
export function autoSyncIntervalMinutes(mode: MarketStorage): number {
  const raw = envValue('MARKET_AUTO_SYNC_MINUTES');
  if (raw !== undefined) {
    const minutes = Number(raw);
    return Number.isFinite(minutes) && minutes > 0 ? Math.min(Math.round(minutes), 10_080) : 0;
  }
  if (mode === 'memoire') return 60;
  if (mode === 'supabase' && envValue('NODE_ENV') !== 'production') return 60;
  return 0;
}

export interface AutoSyncOptions {
  origin: 'nest' | 'next';
  delayMs?: number;
  log?: (message: string) => void;
}

function describe(results: SyncRunSummary[]): string {
  const ran = results.filter((r) => r.status !== 'ignore');
  if (ran.length === 0) return 'aucune source due';
  return ran
    .map((r) => `${r.sourceId} ${r.status} (+${r.itemsInserted} / ~${r.itemsUpdated} / refus ${r.itemsRejected})${r.error ? ` — ${r.error.slice(0, 120)}` : ''}`)
    .join(' ; ');
}

/**
 * Démarre la synchronisation automatique (une seule fois par processus).
 * Renvoie vrai si elle a été programmée par cet appel.
 */
export function startMarketAutoSync(
  services: { mode: MarketStorage; sync: Pick<MarketSyncService, 'runDue'> },
  options: AutoSyncOptions,
): boolean {
  const current = state();
  if (current.started) return false;
  const blocked = autoSyncBlockedReason();
  const minutes = autoSyncIntervalMinutes(services.mode);
  if (blocked || minutes === 0 || services.mode === 'aucun') return false;

  const log = options.log ?? ((message: string) => console.log(message));
  const budgetMs = envInt('MARKET_AUTO_SYNC_BUDGET_MS', DEFAULT_AUTO_SYNC_BUDGET_MS, 10_000, 3_600_000);
  const run = (): Promise<SyncRunSummary[] | null> => {
    if (current.running && current.lastRun) return current.lastRun;
    current.running = true;
    const pass = services.sync
      .runDue({ triggeredBy: 'cron', budgetMs })
      .then((results) => {
        log(`[market-data] synchronisation automatique (${services.mode}) : ${describe(results)}`);
        return results;
      })
      .catch((error: unknown) => {
        log(`[market-data] synchronisation automatique en échec : ${safeErrorMessage(error)}`);
        return null;
      })
      .finally(() => {
        current.running = false;
      });
    current.lastRun = pass;
    return pass;
  };
  const runFirst = () => {
    if (current.firstTimer) clearTimeout(current.firstTimer);
    current.firstTimer = null;
    current.firstRun ??= run();
    return current.firstRun;
  };

  current.started = true;
  current.origin = options.origin;
  current.startFirstRun = runFirst;
  current.firstTimer = setTimeout(() => void runFirst(), options.delayMs ?? DEFAULT_AUTO_SYNC_DELAY_MS);
  current.interval = setInterval(() => void run(), minutes * 60_000);
  // Les minuteries ne retiennent jamais le processus (arrêt propre, outils).
  current.firstTimer.unref?.();
  current.interval.unref?.();
  log(
    `[market-data] synchronisation automatique programmée (${options.origin}, stockage ${services.mode}) : première passe dans ${Math.round(
      (options.delayMs ?? DEFAULT_AUTO_SYNC_DELAY_MS) / 1000,
    )} s, puis toutes les ${minutes} min`,
  );
  return true;
}

/** Arrête la synchronisation automatique (arrêt de l'application, tests). */
export function stopMarketAutoSync(): void {
  const current = state();
  if (current.firstTimer) clearTimeout(current.firstTimer);
  if (current.interval) clearInterval(current.interval);
  current.firstTimer = null;
  current.interval = null;
  current.started = false;
  current.origin = null;
  current.firstRun = null;
  current.startFirstRun = null;
}

/**
 * Première passe de la synchronisation automatique, lancée tout de suite si
 * sa minuterie n'a pas encore expiré (instance neuve : la valorisation
 * l'attend au lieu de répondre « données insuffisantes »). Null si aucune
 * synchronisation n'est programmée dans ce processus (tests, build,
 * Supabase en production, `MARKET_AUTO_SYNC_MINUTES=0`).
 */
export function firstAutoSyncRun(): Promise<SyncRunSummary[] | null> | null {
  return state().startFirstRun?.() ?? null;
}

/** Passe en cours (ou dernière passe) de la synchronisation automatique, pour les tests et l'arrêt. */
export function lastAutoSyncRun(): Promise<SyncRunSummary[] | null> | null {
  return state().lastRun;
}
