/**
 * Calculs de la cave, identiques au site (`components/dashboard/portfolio-history.ts`).
 * Les scores à 0 sont inconnus : exclus des moyennes au lieu de les tirer vers zéro.
 */
import { regionCountry, type RegionCountry } from '../../../backend/src/shared/regions';
import type { AlertSeverity, Bottle, CellarAlert, Region } from '../api/types';

export function bottleValue(bottle: Bottle): number {
  return (bottle.valeurUnitaire || 0) * (bottle.quantite || 0);
}

export interface CellarTotals {
  value: number;
  bottles: number;
  references: number;
  bottlesWithoutDeclaredValue: number;
  averageConfidence: number | null;
  weightedLiquidity: number | null;
}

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
  value: number;
  /** Part de la valeur déclarée, ou du nombre de bouteilles si aucune valeur n'est déclarée (%). */
  pct: number;
  bottles: number;
  references: number;
}

export function aggregateByRegion(bottles: readonly Bottle[]): RegionAggregate[] {
  const groups = new Map<string, Bottle[]>();
  for (const bottle of bottles) {
    const region = bottle.region || 'Autre';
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
        pct: total > 0 ? (totals.value / total) * 100 : totalBottles > 0 ? (totals.bottles / totalBottles) * 100 : 0,
        bottles: totals.bottles,
        references: totals.references,
      };
    })
    .sort((a, b) => b.value - a.value || b.bottles - a.bottles);
}

/** Bouteilles les plus valorisées (valeur déclarée × quantité). */
export function topByDeclaredValue(bottles: readonly Bottle[], count = 5): Bottle[] {
  return [...bottles].filter((bottle) => bottleValue(bottle) > 0).sort((a, b) => bottleValue(b) - bottleValue(a)).slice(0, count);
}

export interface CellarFilter {
  search: string;
  /** 'all', un pays, ou null = « Autres régions ». */
  country: RegionCountry | null | 'all';
  region: Region | 'all';
  sort: 'recent' | 'valeur' | 'nom' | 'millesime';
}

export const DEFAULT_FILTER: CellarFilter = { search: '', country: 'all', region: 'all', sort: 'recent' };

/** Recherche sans accents ni casse : « cote rotie » trouve « Côte-Rôtie ». */
export function normalizeSearch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[-'’]/g, ' ')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function filterBottles(bottles: readonly Bottle[], filter: CellarFilter): Bottle[] {
  const query = normalizeSearch(filter.search);
  const filtered = bottles.filter((bottle) => {
    if (filter.country !== 'all' && regionCountry(bottle.region) !== filter.country) return false;
    if (filter.region !== 'all' && bottle.region !== filter.region) return false;
    if (!query) return true;
    const haystack = normalizeSearch(`${bottle.nom} ${bottle.appellation} ${bottle.region} ${bottle.millesime}`);
    return query.split(' ').every((term) => haystack.includes(term));
  });
  const sorted = [...filtered];
  switch (filter.sort) {
    case 'valeur':
      sorted.sort((a, b) => bottleValue(b) - bottleValue(a));
      break;
    case 'nom':
      sorted.sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
      break;
    case 'millesime':
      // NV en dernier, puis du plus ancien au plus récent.
      sorted.sort((a, b) => (a.millesime === 'NV' ? 1 : b.millesime === 'NV' ? -1 : a.millesime.localeCompare(b.millesime)));
      break;
    default:
      sorted.sort((a, b) => (b.addedAt ?? '').localeCompare(a.addedAt ?? ''));
  }
  return sorted;
}

/** Pays présents dans la cave, pour le filtre « pays, puis région » (#197). */
export function countriesOf(bottles: readonly Bottle[]): (RegionCountry | null)[] {
  const set = new Set<RegionCountry | null>();
  for (const bottle of bottles) set.add(regionCountry(bottle.region));
  return [...set].sort((a, b) => (a === null ? 1 : b === null ? -1 : a.localeCompare(b)));
}

export function regionsOf(bottles: readonly Bottle[], country: RegionCountry | null | 'all'): Region[] {
  const set = new Set<Region>();
  for (const bottle of bottles) {
    if (country === 'all' || regionCountry(bottle.region) === country) set.add(bottle.region);
  }
  return [...set].sort((a, b) => a.localeCompare(b, 'fr'));
}

const SEVERITY_ORDER: AlertSeverity[] = ['critique', 'attention', 'opportunite', 'info'];

/** Alertes triées de la plus grave à la moins grave. */
export function sortAlerts(alerts: readonly CellarAlert[]): CellarAlert[] {
  return [...alerts].sort((a, b) => SEVERITY_ORDER.indexOf(a.severity) - SEVERITY_ORDER.indexOf(b.severity));
}
