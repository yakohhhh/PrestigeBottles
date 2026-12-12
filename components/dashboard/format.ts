/**
 * Module unique des formats régionaux (#202, #203) : montants, nombres, dates,
 * pays et saisie des montants selon la langue. Seul fichier à nommer une locale
 * Intl (`git grep -E 'fr-FR|fr_FR'`, admin mis à part). Toute valeur absente
 * s'affiche « — » : jamais de chiffre inventé pour combler un vide.
 */

import { useMemo, type CSSProperties } from "react";
import { useLocale, useMessages } from "next-intl";
import { regionColor as referenceRegionColor, regionLabel as referenceRegionLabel } from "@/backend/src/shared/regions";
import type { Locale } from "@/i18n/locale";
import fr from "@/messages/fr.json";

export const PLACEHOLDER = "—";

const INTL_LOCALES: Record<Locale, string> = { fr: "fr-FR", es: "es-ES" };

/** Fuseau explicite, le même que `i18n/request.ts` : le serveur et le navigateur écrivent la même date (pas d'écart d'hydratation). */
export const TIME_ZONE = "Europe/Madrid";

/** Locale Intl d'une langue de l'interface : `fr` → « fr-FR ». */
export function intlLocale(locale: Locale): string {
  return INTL_LOCALES[locale];
}

/** Locale Open Graph d'une langue : `fr` → « fr_FR ». */
export function openGraphLocale(locale: Locale): string {
  return INTL_LOCALES[locale].replace("-", "_");
}

/** Plafond d'un montant saisi, le même que l'API. */
export const MAX_AMOUNT = 10_000_000;

export type AmountError = "invalid" | "ambiguous" | "tooLarge";
/** Montant saisi : `empty` = champ vide (valeur non renseignée, 0). */
export type ParsedAmount = { ok: true; value: number; empty: boolean } | { ok: false; error: AmountError };

/**
 * Lit un montant saisi selon la langue (#202). La virgule (séparateur décimal
 * de la langue) porte les décimales ; les espaces (normale, insécable, fine
 * insécable) et le point suivi de trois chiffres séparent les milliers :
 * es « 1.250 » → 1250, « 1.250,50 » → 1250,5 ; fr « 1 250,5 » → 1250,5.
 * Un point suivi d'un ou deux chiffres en fin de saisie reste une décimale
 * (« 12.5 »). Une saisie qui admet deux lectures (« 1,250 », « 0.500 ») ou
 * illisible est refusée explicitement, jamais corrigée en silence.
 */
export function parseAmount(raw: string, locale: Locale): ParsedAmount {
  const decimal = decimalSeparator(INTL_LOCALES[locale]);
  const other = decimal === "," ? "." : ",";
  const text = raw.replace(/€/g, "").trim().replace(/\s+/g, " ");
  if (text === "") return { ok: true, value: 0, empty: true };
  if (!/^[\d., ]+$/.test(text)) return { ok: false, error: "invalid" };

  const parts = text.split(decimal);
  if (parts.length > 2) return { ok: false, error: "invalid" };
  let [integer, fraction] = parts as [string, string | undefined];
  if (fraction === undefined) {
    // Sans séparateur décimal de la langue : « 12.5 » reste une décimale, « 1.250 » des milliers.
    const index = text.lastIndexOf(other);
    const tail = index >= 0 ? text.slice(index + 1) : "";
    if (index >= 0 && /^\d{1,2}$/.test(tail) && !text.slice(0, index).includes(other)) {
      integer = text.slice(0, index);
      fraction = tail;
    }
  }
  if (fraction !== undefined && !/^\d{1,2}$/.test(fraction)) {
    return { ok: false, error: /^\d{3}$/.test(fraction) && /^\d+$/.test(integer) ? "ambiguous" : "invalid" };
  }
  const grouped = new RegExp(`^\\d{1,3}(?:[ ${other === "." ? "\\." : other}]\\d{3})+$`).test(integer);
  if (!/^\d+$/.test(integer) && !grouped) return { ok: false, error: "invalid" };
  // « 0.500 » : un groupe de milliers derrière un zéro se lit aussi 0,5.
  if (grouped && integer.startsWith("0")) return { ok: false, error: "ambiguous" };

  const value = Number(`${integer.replace(/\D/g, "")}.${fraction ?? "0"}`);
  if (!Number.isFinite(value)) return { ok: false, error: "invalid" };
  if (value > MAX_AMOUNT) return { ok: false, error: "tooLarge" };
  return { ok: true, value: Math.round(value * 100) / 100, empty: false };
}

function decimalSeparator(intl: string): string {
  return new Intl.NumberFormat(intl).formatToParts(1.5).find((part) => part.type === "decimal")?.value ?? ",";
}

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
  const amountInputFormatter = new Intl.NumberFormat(intl, { maximumFractionDigits: 2, useGrouping: false });
  const countryNames = new Intl.DisplayNames([intl], { type: "region", fallback: "code" });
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
    return date.toLocaleDateString(intl, { day: "numeric", month: "short", year: "numeric", timeZone: TIME_ZONE, ...options });
  }

  function formatDateTime(value: string | number | null | undefined): string {
    if (value === null || value === undefined || value === "") return PLACEHOLDER;
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return PLACEHOLDER;
    return date.toLocaleString(intl, {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: TIME_ZONE,
    });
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
    /** Montant saisi dans un champ, lu selon la langue (voir `parseAmount`). */
    parseAmount: (raw: string) => parseAmount(raw, locale),
    /** Montant pré-rempli dans un champ, relu tel quel par `parseAmount` : es 1250.5 → « 1250,5 ». */
    formatAmountInput: (value: number) => amountInputFormatter.format(value),
    /** Nom du pays d'un code ISO 3166 : es « CA » → « Canadá » ; un code illisible s'affiche tel quel. */
    countryName: (code: string) => {
      try {
        return countryNames.of(code.toUpperCase()) ?? code;
      } catch {
        return code;
      }
    },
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
