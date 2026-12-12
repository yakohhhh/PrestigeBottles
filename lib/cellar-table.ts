import type { Bottle } from "@/lib/api";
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

/** Tri de la cave ; les cuvées non millésimées (« NV ») restent en fin de liste dans les deux sens. */
export function sortBottles(bottles: Bottle[], field: CellarSortField, direction: SortDirection, locale = "fr"): Bottle[] {
  const sign = direction === "asc" ? 1 : -1;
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
        return sign * (a.confiance - b.confiance);
      case "liquidite":
        return sign * (a.liquidite - b.liquidite);
      case "tendance":
        return sign * (a.tendance12m - b.tendance12m);
    }
  });
}

const CSV_COLUMNS = [
  "nom",
  "appellation",
  "region",
  "millesime",
  "quantite",
  "valeurUnitaire",
  "confiance",
  "liquidite",
  "tendance12m",
] as const satisfies readonly (keyof Bottle)[];

/** Contenu CSV de la cave ; la région porte son libellé (« Ribera del Duero »), pas son code. */
export function cellarCsv(bottles: Bottle[], regionLabel: (region: string) => string): string {
  return [
    CSV_COLUMNS.join(","),
    ...bottles.map((bottle) =>
      CSV_COLUMNS.map((column) => csvCell(column === "region" ? regionLabel(bottle.region) : bottle[column])).join(","),
    ),
  ].join("\r\n");
}
