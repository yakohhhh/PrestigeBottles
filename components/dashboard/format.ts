/**
 * Formats d'affichage partagés par le tableau de bord. Toute valeur absente
 * s'affiche « — » : jamais de chiffre inventé pour combler un vide.
 */

import { useMemo, type CSSProperties } from "react";
import { useLocale, useMessages } from "next-intl";
import { regionColor as referenceRegionColor, regionLabel as referenceRegionLabel } from "@/backend/src/shared/regions";
import type { Locale } from "@/i18n/locale";
import fr from "@/messages/fr.json";

export const PLACEHOLDER = "—";

const INTL_LOCALES: Record<Locale, string> = { fr: "fr-FR", es: "es-ES" };

function isNumber(value: number | null | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

/** Formats et libellés d'une langue (#203) ; les libellés viennent des catalogues `messages/`. */
export function createFormat(locale: Locale, labels: typeof fr.labels = fr.labels) {
  const intl = INTL_LOCALES[locale];
  const euroFormatter = new Intl.NumberFormat(intl, { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
  const euroPreciseFormatter = new Intl.NumberFormat(intl, {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const numberFormatter = new Intl.NumberFormat(intl, { maximumFractionDigits: 0 });
  const wineTypes: Record<string, string> = labels.wineType;
  const observationKinds: Record<string, string> = labels.observationKind;
  const sourceKinds: Record<string, string> = labels.sourceKind;
  // Noms du registre qui portent une précision en français ; les autres sont des noms propres.
  const sourceNames: Record<string, string> = labels.sourceName;

  function formatEur(value: number | null | undefined, { precise = false } = {}): string {
    if (!isNumber(value)) return PLACEHOLDER;
    return (precise ? euroPreciseFormatter : euroFormatter).format(value);
  }

  /** Axe de graphique : 48 750 → « 49 k€ ». */
  function formatEurCompact(value: number): string {
    if (Math.abs(value) >= 1000) return `${numberFormatter.format(value / 1000)} k€`;
    return `${numberFormatter.format(value)} €`;
  }

  function formatNumber(value: number | null | undefined): string {
    return isNumber(value) ? numberFormatter.format(value) : PLACEHOLDER;
  }

  /** Variation signée : 6.42 → « +6,4 % ». */
  function formatPct(value: number | null | undefined, { signed = true, digits = 1 } = {}): string {
    if (!isNumber(value)) return PLACEHOLDER;
    const formatted = value.toLocaleString(intl, { minimumFractionDigits: digits, maximumFractionDigits: digits });
    return `${signed && value > 0 ? "+" : ""}${formatted} %`;
  }

  function formatScore(value: number | null | undefined): string {
    return isNumber(value) ? `${Math.round(value)}/100` : PLACEHOLDER;
  }

  function formatDate(value: string | number | null | undefined, options: Intl.DateTimeFormatOptions = {}): string {
    if (value === null || value === undefined || value === "") return PLACEHOLDER;
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return PLACEHOLDER;
    return date.toLocaleDateString(intl, { day: "numeric", month: "short", year: "numeric", ...options });
  }

  function formatDateTime(value: string | number | null | undefined): string {
    if (value === null || value === undefined || value === "") return PLACEHOLDER;
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return PLACEHOLDER;
    return date.toLocaleString(intl, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  }

  /** « à l'instant », « il y a 5 min », « il y a 3 h », « il y a 2 j », puis la date. */
  function formatRelativeTime(value: string | number, now = Date.now()): string {
    const time = typeof value === "number" ? value : new Date(value).getTime();
    if (!Number.isFinite(time)) return PLACEHOLDER;
    const ago = (template: string, count: number) => template.replace("{count}", String(count));
    const seconds = Math.max(0, Math.round((now - time) / 1000));
    if (seconds < 45) return labels.relative.justNow;
    const minutes = Math.round(seconds / 60);
    if (minutes < 60) return ago(labels.relative.minutesAgo, minutes);
    const hours = Math.round(minutes / 60);
    if (hours < 24) return ago(labels.relative.hoursAgo, hours);
    const days = Math.round(hours / 24);
    if (days < 30) return ago(labels.relative.daysAgo, days);
    return formatDate(time);
  }

  return {
    locale,
    intl,
    formatEur,
    formatEurCompact,
    formatNumber,
    formatPct,
    formatScore,
    formatDate,
    formatDateTime,
    formatRelativeTime,
    /** Nature de vin du référentiel ; un code inconnu s'affiche tel quel. */
    wineType: (type: string) => wineTypes[type] ?? type,
    /** Nature d'observation de marché ; un code inconnu s'affiche tel quel. */
    observationKind: (kind: string) => observationKinds[kind] ?? kind,
    /** Nature d'une source de marché ; un code inconnu s'affiche tel quel. */
    sourceKind: (kind: string) => sourceKinds[kind] ?? kind,
    sourceName: (source: { id: string; name: string }) => sourceNames[source.id] ?? source.name,
    regionLabel: (region: string) => referenceRegionLabel(region, locale),
  };
}

export type Format = ReturnType<typeof createFormat>;

/** Formats de la langue de l'interface. */
export function useFormat(): Format {
  const locale = useLocale();
  const messages = useMessages();
  return useMemo(() => createFormat(locale, messages.labels), [locale, messages]);
}

// Version française, pour les écrans hors du parcours traduit (admin, marketplace, rapports).
export const {
  formatEur,
  formatEurCompact,
  formatNumber,
  formatPct,
  formatScore,
  formatDate,
  formatDateTime,
  formatRelativeTime,
} = createFormat("fr");

/** Libellés français des natures de vin du référentiel. */
export const WINE_TYPE_LABELS: Record<string, string> = fr.labels.wineType;

/** Libellés des natures d'observation de marché. */
export const OBSERVATION_KIND_LABELS: Record<string, string> = fr.labels.observationKind;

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
