import type { ValuationReport } from "@/lib/api";

/**
 * Valeur de marché d'un rapport (#266) : null quand aucune ligne n'a de cote,
 * pour afficher « — » au lieu d'un « 0 € » qui passerait pour une estimation.
 */
export function reportMarketTotal(report: Pick<ValuationReport, "lines" | "totalMarketValue">): number | null {
  return report.lines.some((line) => line.valeurUnitaireMarche !== null) ? report.totalMarketValue : null;
}
