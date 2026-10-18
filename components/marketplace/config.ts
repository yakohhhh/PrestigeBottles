import type { ComponentType } from "react";
import { Archive, CheckCircle, Clock, FileText, ShoppingCart } from "lucide-react";
import type { Bottle, BottleFormat, ListingStatus, Region, WineTypeCode } from "@/lib/api";

/**
 * Libellés et styles partagés par la marketplace (onglets « Mes annonces » et
 * « Explorer »). Périmètre du site : vins et champagnes uniquement.
 */

export const ALL_REGIONS: Region[] = [
  "Bordeaux",
  "Bourgogne",
  "Champagne",
  "Rhone",
  "Loire",
  "Alsace",
  "Languedoc",
  "Provence",
  "Autre",
];

export const ALL_WINE_TYPES: WineTypeCode[] = [
  "vin_rouge",
  "vin_blanc",
  "vin_rose",
  "vin_liquoreux",
  "vin_effervescent",
  "champagne",
];

export const FORMAT_OPTIONS: { value: BottleFormat; label: string }[] = [
  { value: "demi-bouteille", label: "Demi-bouteille (37,5 cl)" },
  { value: "bouteille", label: "Bouteille (75 cl)" },
  { value: "magnum", label: "Magnum (1,5 L)" },
  { value: "double-magnum", label: "Double magnum (3 L)" },
  { value: "jeroboam", label: "Jéroboam (4,5 L)" },
  { value: "rehoboam", label: "Réhoboam (4,5 L)" },
  { value: "mathusalem", label: "Mathusalem (6 L)" },
  { value: "imperiale", label: "Impériale (6 L)" },
];

export const FORMAT_SHORT_LABELS: Record<BottleFormat, string> = {
  "demi-bouteille": "Demi-bouteille",
  bouteille: "Bouteille",
  magnum: "Magnum",
  "double-magnum": "Double magnum",
  jeroboam: "Jéroboam",
  rehoboam: "Réhoboam",
  mathusalem: "Mathusalem",
  imperiale: "Impériale",
};

/** Commission prélevée par Prestige Bottles sur une vente entre membres. */
export const COMMISSION_RATE = 0.05;

export const regionStyles: Record<string, string> = {
  Bordeaux: "bg-wine/10 text-wine border-wine/20",
  Bourgogne: "bg-gold/10 text-gold-muted border-gold/20",
  Champagne: "bg-olive/10 text-olive border-olive/20",
  Rhone: "bg-rose-50 text-rose-600 border-rose-200",
  Loire: "bg-blue-50 text-blue-600 border-blue-200",
  Alsace: "bg-purple-50 text-purple-600 border-purple-200",
  Languedoc: "bg-orange-50 text-orange-600 border-orange-200",
  Provence: "bg-pink-50 text-pink-600 border-pink-200",
  Autre: "bg-slate/10 text-slate border-slate/20",
};

export const DEFAULT_REGION_STYLE = "bg-slate/10 text-slate border-slate/20";

/** Visuel de substitution (pas de photo d'illustration) par nature de vin. */
export const wineTypeVisual: Record<WineTypeCode, { gradient: string; iconColor: string; dot: string }> = {
  vin_rouge: {
    gradient: "from-[#722F37]/20 via-[#722F37]/10 to-[#722F37]/5",
    iconColor: "text-wine/60",
    dot: "bg-wine",
  },
  vin_blanc: {
    gradient: "from-[#B8963E]/20 via-[#B8963E]/10 to-[#B8963E]/5",
    iconColor: "text-gold/60",
    dot: "bg-gold",
  },
  vin_rose: {
    gradient: "from-pink-200/40 via-pink-100/20 to-pink-50/10",
    iconColor: "text-pink-400/60",
    dot: "bg-pink-400",
  },
  vin_liquoreux: {
    gradient: "from-amber-300/30 via-amber-200/15 to-amber-50/10",
    iconColor: "text-amber-600/60",
    dot: "bg-amber-500",
  },
  vin_effervescent: {
    gradient: "from-[#6F7D4E]/15 via-[#6F7D4E]/8 to-surface-bg",
    iconColor: "text-olive/60",
    dot: "bg-olive",
  },
  champagne: {
    gradient: "from-[#C9A86A]/25 via-[#6F7D4E]/10 to-surface-bg",
    iconColor: "text-olive/60",
    dot: "bg-olive",
  },
};

export const listingStatusConfig: Record<
  ListingStatus,
  { label: string; className: string; Icon: ComponentType<{ className?: string }> }
> = {
  brouillon: {
    label: "Brouillon",
    className: "bg-surface-bg text-slate border-surface-border",
    Icon: FileText,
  },
  active: {
    label: "En vente",
    className: "bg-blue-50 text-blue-700 border-blue-200",
    Icon: ShoppingCart,
  },
  reservee: {
    label: "Réservée",
    className: "bg-amber-50 text-amber-700 border-amber-200",
    Icon: Clock,
  },
  vendue: {
    label: "Vendue",
    className: "bg-green-50 text-green-700 border-green-200",
    Icon: CheckCircle,
  },
  retiree: {
    label: "Retirée",
    className: "bg-slate/10 text-slate border-slate/20",
    Icon: Archive,
  },
};

/** Statuts d'une annonce « en vente » (visible et achetable). */
export const ON_SALE_STATUSES: ListingStatus[] = ["active", "reservee"];

/** Suppression définitive autorisée (même règle que la base). */
export const DELETABLE_STATUSES: ListingStatus[] = ["brouillon", "retiree"];

const VINTAGE_PATTERN = /^(NV|\d{4})$/;

export function isValidVintage(value: string): boolean {
  return VINTAGE_PATTERN.test(value);
}

/** Millésime de la cave ramené au format attendu par l'annonce (« 2015 » ou « NV »). */
export function normalizeVintage(value: string | null | undefined): string {
  const trimmed = (value ?? "").trim();
  if (/^(nv|n\.v\.|sans millésime)$/i.test(trimmed)) return "NV";
  const year = trimmed.match(/\b(\d{4})\b/);
  return year ? year[1] : trimmed.toUpperCase();
}

function normalizeColor(color: string): string {
  return color
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim()
    .toLowerCase();
}

/**
 * Nature du vin déduite de la bouteille de la cave ; `null` quand la couleur
 * est inconnue (le membre choisit alors lui-même).
 */
export function deriveWineType(bottle: Pick<Bottle, "color" | "region">): WineTypeCode | null {
  if (!bottle.color) return null;
  switch (normalizeColor(bottle.color)) {
    case "rouge":
      return "vin_rouge";
    case "blanc":
      return "vin_blanc";
    case "rose":
      return "vin_rose";
    case "liquoreux":
      return "vin_liquoreux";
    case "effervescent":
      return bottle.region === "Champagne" ? "champagne" : "vin_effervescent";
    case "champagne":
      return "champagne";
    default:
      return null;
  }
}

const NEW_LISTING_MS = 7 * 24 * 60 * 60 * 1000;

export function isNewListing(createdAt: string, now: number): boolean {
  const time = new Date(createdAt).getTime();
  return Number.isFinite(time) && now - time < NEW_LISTING_MS;
}

/** Message d'erreur lisible (l'API renvoie un message en français quand elle en a un). */
export function errorText(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message && !/^Requête \/|^Failed to/.test(error.message)) {
    return error.message;
  }
  return fallback;
}
