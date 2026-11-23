/**
 * Jeu de données complet d'une source (#69, revue de #225) : une source dont
 * chaque synchronisation rend TOUT son jeu (`faits-publics`, versionné dans le
 * code) déclare la liste de ses références externes. Une observation déjà
 * écrite de cette source dont la référence n'y figure plus (ligne retirée pour
 * légalité, à la demande d'un ayant droit, ou corrigée) est exclue des cotes
 * avec les colonnes existantes `market_observations.excluded` et
 * `exclusion_reason`, puis ses millésimes sont recalculés.
 *
 * - Idempotent : une observation déjà exclue n'est pas réécrite.
 * - Réversible : une référence revenue dans le jeu est réintégrée, seulement
 *   si elle avait été exclue par ce mécanisme (motif commençant par
 *   `DATASET_WITHDRAWAL_PREFIX`) ; une exclusion manuelle (doublon, lot mixte)
 *   n'est jamais levée.
 * - Limité à la source synchronisée : les autres sources ne sont pas lues.
 * - Une observation sans référence ne peut pas appartenir au jeu : exclue.
 * - Copies effacées (revue de #225) : l'historique des cotes
 *   (`wine_valuations.comparables`) recopie source, prix, date, maison et
 *   référence des ventes retenues. Les lignes d'historique qui citent une
 *   observation sortie du jeu sont supprimées, à chaque synchronisation
 *   (une suppression interrompue est reprise), et leurs millésimes recalculés :
 *   le recalcul réécrit le point courant sans ces ventes.
 */

/** Longueur maximale d'une référence externe stockée (`canonical.ts`, `clean(raw.externalRef, 200)`). */
export const EXTERNAL_REF_MAX_LENGTH = 200;

/** Début du motif d'exclusion posé par ce mécanisme (seul motif qu'il lève). */
export const DATASET_WITHDRAWAL_PREFIX = 'retirée du jeu de données de la source';

/** Jeu complet déclaré par un connecteur (`ConnectorOutput.dataset`). */
export interface DatasetSnapshot {
  /** Toutes les références externes du jeu (`external_ref`), lignes valides ou non. */
  externalRefs: readonly string[];
  /** Version du jeu (date du relevé), reprise dans le motif d'exclusion. */
  version: string;
}

/** Observation stockée, réduite à ce que la réconciliation lit. */
export interface StoredObservationRef {
  id: string;
  externalRef: string | null;
  wineVintageId: string;
  excluded: boolean;
  exclusionReason: string | null;
}

export interface DatasetWithdrawalPlan {
  reason: string;
  exclude: StoredObservationRef[];
  restore: StoredObservationRef[];
  /**
   * Toutes les observations de la source hors du jeu, déjà exclues ou non
   * (quel que soit le motif) : leurs copies dans l'historique des cotes sont
   * supprimées (`valuationCitesWithdrawn`).
   */
  withdrawn: StoredObservationRef[];
}

/** Bilan d'une réconciliation (`MarketStore.reconcileDataset`). */
export interface DatasetWithdrawalReport {
  /** Observations nouvellement exclues (référence absente du jeu). */
  excluded: number;
  /** Observations réintégrées (référence revenue dans le jeu). */
  restored: number;
  /** Lignes d'historique des cotes (`wine_valuations`) supprimées : elles citaient une observation hors du jeu. */
  valuationsPurged: number;
  /** Millésimes dont la synthèse est à recalculer. */
  vintageIds: string[];
}

export function datasetWithdrawalReason(version: string): string {
  return `${DATASET_WITHDRAWAL_PREFIX} (version ${version})`;
}

/** Référence telle qu'elle est stockée (espaces retirés, 200 caractères au plus). */
export function storedExternalRef(ref: string | null | undefined): string | null {
  const clean = (ref ?? '').trim().slice(0, EXTERNAL_REF_MAX_LENGTH);
  return clean || null;
}

/** Observations à exclure et à réintégrer pour aligner la base sur le jeu. */
export function planDatasetWithdrawal(rows: readonly StoredObservationRef[], snapshot: DatasetSnapshot): DatasetWithdrawalPlan {
  const refs = new Set(snapshot.externalRefs.map(storedExternalRef).filter((ref): ref is string => ref !== null));
  const inDataset = (row: StoredObservationRef) => {
    const ref = storedExternalRef(row.externalRef);
    return ref !== null && refs.has(ref);
  };
  const withdrawn = rows.filter((row) => !inDataset(row));
  return {
    reason: datasetWithdrawalReason(snapshot.version),
    exclude: withdrawn.filter((row) => !row.excluded),
    restore: rows.filter((row) => row.excluded && (row.exclusionReason ?? '').startsWith(DATASET_WITHDRAWAL_PREFIX) && inDataset(row)),
    withdrawn,
  };
}

/**
 * Vrai si une ligne d'historique des cotes (`wine_valuations.comparables`,
 * écrit par `computeSummary`) cite une des observations données
 * (`observationId`).
 */
export function valuationCitesWithdrawn(comparables: unknown, withdrawnIds: ReadonlySet<string>): boolean {
  if (!Array.isArray(comparables) || withdrawnIds.size === 0) return false;
  return comparables.some((comparable) => {
    const id = (comparable as { observationId?: unknown } | null)?.observationId;
    return typeof id === 'string' && withdrawnIds.has(id);
  });
}

/** Historique supprimé par la réconciliation : nombre de lignes et millésimes concernés (à recalculer). */
export interface ValuationPurge {
  purged: number;
  vintageIds: string[];
}

export function withdrawalReport(plan: DatasetWithdrawalPlan, purge: ValuationPurge = { purged: 0, vintageIds: [] }): DatasetWithdrawalReport {
  return {
    excluded: plan.exclude.length,
    restored: plan.restore.length,
    valuationsPurged: purge.purged,
    vintageIds: [...new Set([...plan.exclude.map((row) => row.wineVintageId), ...plan.restore.map((row) => row.wineVintageId), ...purge.vintageIds])],
  };
}
