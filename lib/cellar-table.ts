import type { Bottle, PositionAnalytics } from "@/lib/api";
import { csvCell } from "@/lib/csv-cell";

/** Tri et export du tableau de la cave (#266), hors du composant pour être testés. */

export type CellarSortField = "nom" | "millesime" | "valeur" | "confiance" | "liquidite" | "tendance";

export type SortDirection = "asc" | "desc";

/** Tri initial de la cave : par nom, de A à Z. */
export const DEFAULT_CELLAR_SORT: { field: CellarSortField; direction: SortDirection } = { field: "nom", direction: "asc" };

/** Sens proposé au premier choix d'une colonne : A→Z pour le nom, le plus grand d'abord pour les chiffres. */
export function initialSortDirection(field: CellarSortField): SortDirection {
  return field === "nom" ? "asc" : "desc";
}

/** Scores calculés des positions (#258), par identifiant de bouteille. */
export type CellarPositions = ReadonlyMap<string, PositionAnalytics>;

const NO_POSITIONS: CellarPositions = new Map();

/** Valeur connue pour le tri ; inconnue = −∞ (toujours après les valeurs connues en ordre décroissant). */
function known(value: number | null | undefined): number {
  return typeof value === "number" && Number.isFinite(value) ? value : Number.NEGATIVE_INFINITY;
}

/** Tri de la cave ; les cuvées non millésimées (« NV ») restent en fin de liste dans les deux sens. */
export function sortBottles(
  bottles: Bottle[],
  field: CellarSortField,
  direction: SortDirection,
  locale = "fr",
  positions: CellarPositions = NO_POSITIONS,
): Bottle[] {
  const sign = direction === "asc" ? 1 : -1;
  const score = (bottle: Bottle, pick: (position: PositionAnalytics) => number | null | undefined) => {
    const position = positions.get(bottle.id);
    return known(position ? pick(position) : null);
  };
  return [...bottles].sort((a, b) => {
    switch (field) {
      case "nom":
        return sign * a.nom.localeCompare(b.nom, locale, { sensitivity: "base" });
      case "millesime": {
        const aNv = a.millesime === "NV";
        const bNv = b.millesime === "NV";
        if (aNv || bNv) return aNv === bNv ? 0 : aNv ? 1 : -1;
        return sign * a.millesime.localeCompare(b.millesime, locale, { numeric: true });
      }
      case "valeur":
        return sign * (a.valeurUnitaire - b.valeurUnitaire);
      case "confiance":
        return sign * compareScores(score(a, (p) => p.confidenceScore), score(b, (p) => p.confidenceScore));
      case "liquidite":
        return sign * compareScores(score(a, (p) => p.liquidity.score), score(b, (p) => p.liquidity.score));
      case "tendance":
        return sign * compareScores(score(a, (p) => p.trend12m.pct), score(b, (p) => p.trend12m.pct));
    }
  });
}

/** -Infinity − -Infinity vaut NaN : deux scores inconnus sont égaux. */
function compareScores(a: number, b: number): number {
  return a === b ? 0 : a - b;
}

const CSV_COLUMNS = ["nom", "appellation", "region", "millesime", "quantite", "valeurUnitaire"] as const satisfies readonly (keyof Bottle)[];

/**
 * Scores calculés (#258) : confiance sur les données, liquidité et tendance
 * sur les ventes du vin ; cellule vide si inconnus, jamais une saisie.
 */
const CSV_COMPUTED_COLUMNS = ["confiance_donnees", "liquidite_ventes_36m", "tendance_12m_ventes_pct"] as const;

/** Contenu CSV de la cave ; la région porte son libellé (« Ribera del Duero »), pas son code. */
export function cellarCsv(
  bottles: Bottle[],
  regionLabel: (region: string) => string,
  positions: CellarPositions = NO_POSITIONS,
): string {
  return [
    [...CSV_COLUMNS, ...CSV_COMPUTED_COLUMNS].join(","),
    ...bottles.map((bottle) => {
      const position = positions.get(bottle.id);
      const computed = [position?.confidenceScore ?? "", position?.liquidity.score ?? "", position?.trend12m.pct ?? ""];
      return [
        ...CSV_COLUMNS.map((column) => csvCell(column === "region" ? regionLabel(bottle.region) : bottle[column])),
        ...computed.map((value) => csvCell(value)),
      ].join(",");
    }),
  ].join("\r\n");
}
