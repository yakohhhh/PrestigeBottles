/**
 * Formats d'affichage partagés par le tableau de bord. Toute valeur absente
 * s'affiche « — » : jamais de chiffre inventé pour combler un vide.
 */

import type { CSSProperties } from "react";
import { regionColor as referenceRegionColor } from "@/backend/src/shared/regions";

export const PLACEHOLDER = "—";

const euroFormatter = new Intl.NumberFormat("fr-FR", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 0,
});

const euroPreciseFormatter = new Intl.NumberFormat("fr-FR", {
  style: "currency",
  currency: "EUR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const numberFormatter = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });

function isNumber(value: number | null | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

export function formatEur(value: number | null | undefined, { precise = false } = {}): string {
  if (!isNumber(value)) return PLACEHOLDER;
  return (precise ? euroPreciseFormatter : euroFormatter).format(value);
}

/** Axe de graphique : 48 750 → « 49 k€ ». */
export function formatEurCompact(value: number): string {
  if (Math.abs(value) >= 1000) return `${numberFormatter.format(value / 1000)} k€`;
  return `${numberFormatter.format(value)} €`;
}

export function formatNumber(value: number | null | undefined): string {
  return isNumber(value) ? numberFormatter.format(value) : PLACEHOLDER;
}

/** Variation signée : 6.42 → « +6,4 % ». */
export function formatPct(value: number | null | undefined, { signed = true, digits = 1 } = {}): string {
  if (!isNumber(value)) return PLACEHOLDER;
  const formatted = value.toLocaleString("fr-FR", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
  return `${signed && value > 0 ? "+" : ""}${formatted} %`;
}

export function formatScore(value: number | null | undefined): string {
  return isNumber(value) ? `${Math.round(value)}/100` : PLACEHOLDER;
}

export function formatDate(value: string | number | null | undefined, options: Intl.DateTimeFormatOptions = {}): string {
  if (value === null || value === undefined || value === "") return PLACEHOLDER;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return PLACEHOLDER;
  return date.toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric", ...options });
}

export function formatDateTime(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === "") return PLACEHOLDER;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return PLACEHOLDER;
  return date.toLocaleString("fr-FR", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

/** « à l'instant », « il y a 5 min », « il y a 3 h », « il y a 2 j », puis la date. */
export function formatRelativeTime(value: string | number, now = Date.now()): string {
  const time = typeof value === "number" ? value : new Date(value).getTime();
  if (!Number.isFinite(time)) return PLACEHOLDER;
  const seconds = Math.max(0, Math.round((now - time) / 1000));
  if (seconds < 45) return "à l'instant";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `il y a ${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `il y a ${hours} h`;
  const days = Math.round(hours / 24);
  if (days < 30) return `il y a ${days} j`;
  return formatDate(time);
}

/** Libellés français des natures de vin du référentiel. */
export const WINE_TYPE_LABELS: Record<string, string> = {
  vin_rouge: "Rouge",
  vin_blanc: "Blanc",
  vin_rose: "Rosé",
  vin_liquoreux: "Liquoreux",
  vin_effervescent: "Effervescent",
  champagne: "Champagne",
  vin_mute: "Muté",
};

/** Libellés des natures d'observation de marché. */
export const OBSERVATION_KIND_LABELS: Record<string, string> = {
  enchere_marteau: "Enchère (marteau)",
  enchere_frais_inclus: "Enchère (frais inclus)",
  transaction_bourse: "Transaction bourse",
  offre_bourse: "Offre bourse",
  demande_bourse: "Demande bourse",
  prix_marchand: "Prix marchand",
  annonce_marketplace: "Annonce",
  vente_marketplace: "Vente marketplace",
  vente_plateforme: "Vente Prestige Bottles",
};

/** Libellés des régions : source unique `backend/src/shared/regions.ts`. */
export { regionLabel } from "@/backend/src/shared/regions";

/**
 * Teintes des régions à l'écran (voir DIRECTION.md) : les cinq premières reprennent
 * l'ordre des séries `--chart-1..5`, les suivantes restent dans la même gamme sourde
 * (terres, lies, feuillages). Un code inconnu garde la couleur du référentiel.
 */
const REGION_TINTS: Record<string, string> = {
  Bordeaux: "#7a1e2c",
  Bourgogne: "#c2a056",
  Champagne: "#5f6f45",
  Rhone: "#b9643f",
  Loire: "#3f5b6b",
  Alsace: "#8a6f8f",
  Languedoc: "#a6873a",
  Provence: "#c58f86",
  Rioja: "#a8323f",
  RiberaDelDuero: "#2f6b4a",
  Priorat: "#4d4a6b",
  Toro: "#6b4226",
  CastillaYLeon: "#8b9a6b",
  Jerez: "#b9803a",
  Penedes: "#5f8a8b",
  Cava: "#a9b8a2",
  Bierzo: "#7d4a5e",
  RiasBaixas: "#4f7d6a",
  EspagneAutre: "#6b6257",
  Autre: "#8c8478",
};

export function regionColor(region: string): string {
  return REGION_TINTS[region] ?? referenceRegionColor(region);
}

/**
 * Pastille de région : fond et bordure teintés de la couleur de la région, le
 * texte reste à l'encre (`text-charcoal`) pour garder le contraste quelle que
 * soit la couleur.
 */
export function regionBadgeStyle(region: string): CSSProperties {
  const color = regionColor(region);
  return { backgroundColor: `${color}1A`, borderColor: `${color}33` };
}
