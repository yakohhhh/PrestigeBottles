import type { ComponentType } from "react";
import { Archive, CheckCircle, Clock, FileText, ShoppingCart } from "lucide-react";
import { ApiError, type Bottle, type BottleFormat, type ListingStatus, type WineTypeCode } from "@/lib/api";

/**
 * Libellés et styles partagés par la marketplace (onglets « Mes annonces » et
 * « Explorer »). Périmètre du site : vins et champagnes uniquement.
 */

export const ALL_WINE_TYPES: WineTypeCode[] = [
  "vin_rouge",
  "vin_blanc",
  "vin_rose",
  "vin_liquoreux",
  "vin_effervescent",
  "champagne",
  "vin_mute",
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

/** Visuel de substitution (pas de photo d'illustration) par nature de vin. */
export const wineTypeVisual: Record<WineTypeCode, { gradient: string; iconColor: string; dot: string }> = {
  vin_rouge: { gradient: "from-wine/15 to-paper-deep", iconColor: "text-wine/60", dot: "bg-wine" },
  vin_blanc: { gradient: "from-gold/20 to-paper-deep", iconColor: "text-gold-ink/60", dot: "bg-gold" },
  vin_rose: { gradient: "from-chart-5/15 to-paper-deep", iconColor: "text-chart-5/60", dot: "bg-chart-5" },
  vin_liquoreux: { gradient: "from-status-amber/20 to-paper-deep", iconColor: "text-status-amber/70", dot: "bg-status-amber" },
  vin_effervescent: { gradient: "from-olive/15 to-paper-deep", iconColor: "text-olive/60", dot: "bg-olive" },
  champagne: { gradient: "from-gold-muted/20 to-paper-deep", iconColor: "text-gold-ink/60", dot: "bg-gold-muted" },
  vin_mute: { gradient: "from-oxblood/20 to-paper-deep", iconColor: "text-oxblood/60", dot: "bg-oxblood" },
};

export const listingStatusConfig: Record<
  ListingStatus,
  { label: string; className: string; Icon: ComponentType<{ className?: string }> }
> = {
  brouillon: {
    label: "Brouillon",
    className: "bg-status-stable/10 text-status-stable border-transparent",
    Icon: FileText,
  },
  active: {
    label: "En vente",
    className: "bg-wine/10 text-wine border-transparent",
    Icon: ShoppingCart,
  },
  reservee: {
    label: "Réservée",
    className: "bg-status-amber/10 text-status-amber border-transparent",
    Icon: Clock,
  },
  vendue: {
    label: "Vendue",
    className: "bg-status-good/10 text-status-good border-transparent",
    Icon: CheckCircle,
  },
  retiree: {
    label: "Retirée",
    className: "bg-status-stable/10 text-status-stable border-transparent",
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

/** Message d'erreur lisible : celui de l'API, sinon `fallback`. */
export function errorText(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message && !(error instanceof ApiError && error.generic)) {
    return error.message;
  }
  return fallback;
}
