"use client";

import { useEffect, useMemo, useState } from "react";
import { fetchValuationHistory, type Bottle, type ValuationVersion } from "@/lib/api";
import { useLiveQuery, type RealtimeStatus } from "@/lib/realtime";

/**
 * Historique de la valeur de la cave reconstruit à partir des versions de
 * valorisation enregistrées pour chaque bouteille (#72). Aucun point n'est
 * interpolé ni inventé : un point par jour où au moins une valorisation a été
 * émise ou reconfirmée.
 */

export interface PortfolioHistoryPoint {
  /** Jour (AAAA-MM-JJ, UTC). */
  date: string;
  /** Somme des valorisations médianes × quantités en cave, en euros. */
  value: number;
}

export interface BottleValuationHistory {
  bottle: Bottle;
  versions: ValuationVersion[];
}

/** Nombre maximal de bouteilles dont on charge l'historique (les plus valorisées). */
export const HISTORY_MAX_BOTTLES = 50;
/** Requêtes simultanées vers l'API pour les chargements par bouteille. */
const CONCURRENCY = 6;

function dayOf(iso: string): string | null {
  const time = Date.parse(iso);
  if (!Number.isFinite(time)) return null;
  return new Date(time).toISOString().slice(0, 10);
}

/**
 * Série de valeur du portefeuille : pour chaque jour où une cote a été
 * enregistrée ou reconfirmée, somme sur les bouteilles de la dernière version
 * connue à cette date (estimatedMid) × quantité actuelle. Une bouteille sans
 * version à une date donnée n'y contribue pas. Seules les cotes issues de
 * ventes comparables sont prises en compte (les anciennes versions de repli
 * heuristique sont ignorées).
 */
export function buildPortfolioHistory(histories: BottleValuationHistory[]): PortfolioHistoryPoint[] {
  const days = new Set<string>();
  const series = histories
    .map(({ bottle, versions: allVersions }) => {
      const versions = allVersions.filter((version) => version.basis === "ventes-comparables");
      const dated = versions
        .map((version) => ({ day: dayOf(version.recordedAt), mid: version.estimatedMid, version: version.version }))
        .filter((entry): entry is { day: string; mid: number; version: number } =>
          entry.day !== null && typeof entry.mid === "number" && Number.isFinite(entry.mid),
        )
        .sort((a, b) => (a.day === b.day ? a.version - b.version : a.day < b.day ? -1 : 1));
      for (const entry of dated) days.add(entry.day);
      for (const version of versions) {
        const confirmed = dayOf(version.lastConfirmedAt);
        if (confirmed) days.add(confirmed);
      }
      return { quantite: Math.max(0, bottle.quantite || 0), dated };
    })
    .filter((entry) => entry.dated.length > 0 && entry.quantite > 0);

  if (series.length === 0) return [];

  const sortedDays = [...days].sort();
  const cursors = series.map(() => -1);
  const points: PortfolioHistoryPoint[] = [];

  for (const day of sortedDays) {
    let value = 0;
    let contributors = 0;
    series.forEach((entry, index) => {
      let cursor = cursors[index];
      while (cursor + 1 < entry.dated.length && entry.dated[cursor + 1].day <= day) cursor += 1;
      cursors[index] = cursor;
      if (cursor >= 0) {
        value += entry.dated[cursor].mid * entry.quantite;
        contributors += 1;
      }
    });
    if (contributors > 0) points.push({ date: day, value: Math.round(value) });
  }
  return points;
}

/** Points postérieurs à `months` mois avant la date de référence. */
export function filterHistoryByMonths(
  points: PortfolioHistoryPoint[],
  months: number,
  referenceTime: number,
): PortfolioHistoryPoint[] {
  const start = new Date(referenceTime);
  start.setUTCMonth(start.getUTCMonth() - months);
  const startDay = start.toISOString().slice(0, 10);
  return points.filter((point) => point.date >= startDay);
}

/** Étiquette d'axe : « 12 mars » sur moins d'un an, « mars 25 » au-delà. */
export function historyTickFormatter(points: PortfolioHistoryPoint[]) {
  const first = points[0] ? Date.parse(points[0].date) : NaN;
  const last = points.length > 0 ? Date.parse(points[points.length - 1].date) : NaN;
  const longSpan = Number.isFinite(first) && Number.isFinite(last) && last - first > 365 * 86_400_000;
  return (date: string) => {
    const parsed = new Date(date);
    if (Number.isNaN(parsed.getTime())) return date;
    return parsed.toLocaleDateString(
      "fr-FR",
      longSpan ? { month: "short", year: "2-digit", timeZone: "UTC" } : { day: "numeric", month: "short", timeZone: "UTC" },
    );
  };
}

/** Variation entre le premier et le dernier point, en %. */
export function historyChangePct(points: PortfolioHistoryPoint[]): number | null {
  if (points.length < 2) return null;
  const first = points[0].value;
  const last = points[points.length - 1].value;
  if (first <= 0) return null;
  return ((last - first) / first) * 100;
}

/**
 * Exécute `task` pour chaque élément avec un nombre limité de requêtes
 * simultanées ; les échecs individuels sont renvoyés sans interrompre le lot.
 */
export async function settleWithConcurrency<T, R>(
  items: readonly T[],
  task: (item: T) => Promise<R>,
  concurrency = CONCURRENCY,
): Promise<PromiseSettledResult<R>[]> {
  const results: PromiseSettledResult<R>[] = new Array(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const index = next++;
      try {
        results[index] = { status: "fulfilled", value: await task(items[index]) };
      } catch (reason) {
        results[index] = { status: "rejected", reason };
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, worker));
  return results;
}

/** Les `limit` bouteilles les plus valorisées (valeur unitaire × quantité). */
export function topBottlesByValue(bottles: readonly Bottle[], limit: number): Bottle[] {
  return [...bottles]
    .sort((a, b) => b.valeurUnitaire * b.quantite - a.valeurUnitaire * a.quantite)
    .slice(0, limit);
}

export interface PortfolioHistoryResult {
  points: PortfolioHistoryPoint[];
  loading: boolean;
  error: Error | null;
  status: RealtimeStatus;
  updatedAt: number | null;
  refresh: () => Promise<void>;
  /** Bouteilles dont l'historique a été chargé / bouteilles de la cave. */
  includedCount: number;
  totalCount: number;
}

/**
 * Historique de valeur de la cave : charge les versions de valorisation des
 * bouteilles (au plus {@link HISTORY_MAX_BOTTLES}, les plus valorisées) et
 * reconstruit la série avec les quantités actuelles.
 */
export function usePortfolioHistory(bottles: Bottle[] | null): PortfolioHistoryResult {
  const selected = useMemo(() => (bottles ? topBottlesByValue(bottles, HISTORY_MAX_BOTTLES) : []), [bottles]);
  const ids = useMemo(() => selected.map((bottle) => bottle.id).sort(), [selected]);

  const query = useLiveQuery<Record<string, ValuationVersion[]>>({
    privateData: true,
    key: `portfolio-history:${ids.join(",")}`,
    fetcher: async () => {
      const settled = await settleWithConcurrency(ids, (id) => fetchValuationHistory(id));
      const fulfilled = settled.filter((result) => result.status === "fulfilled");
      if (ids.length > 0 && fulfilled.length === 0) {
        const first = settled[0];
        throw first.status === "rejected" && first.reason instanceof Error
          ? first.reason
          : new Error("Historique de valorisation indisponible");
      }
      const byId: Record<string, ValuationVersion[]> = {};
      settled.forEach((result, index) => {
        if (result.status === "fulfilled") byId[ids[index]] = result.value;
      });
      return byId;
    },
    topics: ["cellar"],
    pollMs: 60_000,
    debounceMs: 2_000,
    enabled: ids.length > 0,
  });

  const points = useMemo(() => {
    if (!query.data) return [];
    const histories = selected
      .map((bottle) => ({ bottle, versions: query.data?.[bottle.id] ?? [] }))
      .filter((entry) => entry.versions.length > 0);
    return buildPortfolioHistory(histories);
  }, [query.data, selected]);

  return {
    points,
    loading: query.loading,
    error: query.error,
    status: query.status,
    updatedAt: query.updatedAt,
    refresh: query.refresh,
    includedCount: selected.length,
    totalCount: bottles?.length ?? 0,
  };
}

// ─── Agrégats de la cave (calculés côté client depuis les bouteilles) ────────

/** Valeur d'une ligne de cave : valeur unitaire × quantité. */
export function bottleValue(bottle: Bottle): number {
  return (bottle.valeurUnitaire || 0) * (bottle.quantite || 0);
}

export interface CellarTotals {
  /** Somme des valeurs déclarées (valeur unitaire × quantité). */
  value: number;
  /** Nombre de bouteilles (somme des quantités). */
  bottles: number;
  references: number;
  /** Bouteilles (quantités) sans valeur déclarée. */
  bottlesWithoutDeclaredValue: number;
  /** Confiance moyenne des bouteilles où elle est renseignée (> 0), pondérée par les quantités ; null sinon. */
  averageConfidence: number | null;
  /** Liquidité moyenne des bouteilles où elle est renseignée (> 0), pondérée par la valeur ; null sinon. */
  weightedLiquidity: number | null;
}

/**
 * Totaux de la cave. Les scores (confiance, liquidité) valant 0 sont inconnus
 * (bouteille scannée sans donnée) : ils sont exclus des moyennes au lieu de
 * les tirer vers zéro, et la moyenne vaut null si aucun n'est renseigné.
 */
export function cellarTotals(bottles: readonly Bottle[]): CellarTotals {
  let value = 0;
  let count = 0;
  let withoutValue = 0;
  let confidenceSum = 0;
  let confidenceCount = 0;
  let liquidityWeighted = 0;
  let liquidityValue = 0;
  let liquidityPlain = 0;
  let liquidityCount = 0;
  for (const bottle of bottles) {
    const quantity = Math.max(0, bottle.quantite || 0);
    const lineValue = bottleValue(bottle);
    value += lineValue;
    count += quantity;
    if (!(bottle.valeurUnitaire > 0)) withoutValue += quantity;
    if (bottle.confiance > 0) {
      confidenceSum += bottle.confiance * quantity;
      confidenceCount += quantity;
    }
    if (bottle.liquidite > 0) {
      liquidityWeighted += bottle.liquidite * lineValue;
      liquidityValue += lineValue;
      liquidityPlain += bottle.liquidite * quantity;
      liquidityCount += quantity;
    }
  }
  return {
    value,
    bottles: count,
    references: bottles.length,
    bottlesWithoutDeclaredValue: withoutValue,
    averageConfidence: confidenceCount > 0 ? confidenceSum / confidenceCount : null,
    weightedLiquidity:
      liquidityValue > 0 ? liquidityWeighted / liquidityValue : liquidityCount > 0 ? liquidityPlain / liquidityCount : null,
  };
}

export interface RegionAggregate {
  region: string;
  /** Valeur déclarée (valeur unitaire × quantité) de la région. */
  value: number;
  /** Part de la valeur déclarée totale, ou du nombre de bouteilles si aucune valeur n'est déclarée, en %. */
  pct: number;
  /** Nombre de bouteilles (somme des quantités). */
  bottles: number;
  references: number;
  /** Liquidité moyenne pondérée par la valeur. */
  liquidity: number | null;
}

/** Répartition de la cave par région, triée par valeur décroissante. */
export function aggregateByRegion(bottles: readonly Bottle[]): RegionAggregate[] {
  const groups = new Map<string, Bottle[]>();
  for (const bottle of bottles) {
    const region = bottle.region || "Autre";
    groups.set(region, [...(groups.get(region) ?? []), bottle]);
  }
  const total = bottles.reduce((sum, bottle) => sum + bottleValue(bottle), 0);
  const totalBottles = bottles.reduce((sum, bottle) => sum + Math.max(0, bottle.quantite || 0), 0);
  return [...groups.entries()]
    .map(([region, items]) => {
      const totals = cellarTotals(items);
      return {
        region,
        value: totals.value,
        pct:
          total > 0
            ? (totals.value / total) * 100
            : totalBottles > 0
              ? (totals.bottles / totalBottles) * 100
              : 0,
        bottles: totals.bottles,
        references: totals.references,
        liquidity: totals.weightedLiquidity,
      };
    })
    .sort((a, b) => b.value - a.value || b.bottles - a.bottles);
}

/** Heure courante relue périodiquement pour les libellés « il y a … ». */
export function useNow(intervalMs = 30_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs]);
  return now;
}
