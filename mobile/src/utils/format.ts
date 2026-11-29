/**
 * Formats d'affichage, alignés sur le site (`components/dashboard/format.ts`).
 * Toute valeur absente s'affiche « — » : jamais de chiffre inventé pour combler un vide.
 */
export { regionColor, regionLabel } from '../../../backend/src/shared/regions';

export const PLACEHOLDER = '—';

const euroFormatter = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
const euroPreciseFormatter = new Intl.NumberFormat('fr-FR', {
  style: 'currency',
  currency: 'EUR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const numberFormatter = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 });

function isNumber(value: number | null | undefined): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

export function formatEur(value: number | null | undefined, { precise = false } = {}): string {
  if (!isNumber(value)) return PLACEHOLDER;
  return (precise ? euroPreciseFormatter : euroFormatter).format(value);
}

/** 48 750 → « 49 k€ ». */
export function formatEurCompact(value: number | null | undefined): string {
  if (!isNumber(value)) return PLACEHOLDER;
  if (Math.abs(value) >= 1000) return `${numberFormatter.format(value / 1000)} k€`;
  return `${numberFormatter.format(value)} €`;
}

/** Fourchette « 1 200 € – 1 500 € ». */
export function formatEurRange(low: number | null | undefined, high: number | null | undefined): string {
  return `${formatEur(low)} – ${formatEur(high)}`;
}

export function formatNumber(value: number | null | undefined): string {
  return isNumber(value) ? numberFormatter.format(value) : PLACEHOLDER;
}

/** Variation signée : 6.42 → « +6,4 % ». */
export function formatPct(value: number | null | undefined, { signed = true, digits = 1 } = {}): string {
  if (!isNumber(value)) return PLACEHOLDER;
  const formatted = value.toLocaleString('fr-FR', { minimumFractionDigits: digits, maximumFractionDigits: digits });
  return `${signed && value > 0 ? '+' : ''}${formatted} %`;
}

/** Score 0-100 ; 0 ou absent = inconnu (« — »). */
export function formatScore(value: number | null | undefined): string {
  return isNumber(value) && value > 0 ? `${Math.round(value)}/100` : PLACEHOLDER;
}

export function formatDate(value: string | number | null | undefined, options: Intl.DateTimeFormatOptions = {}): string {
  if (value === null || value === undefined || value === '') return PLACEHOLDER;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return PLACEHOLDER;
  return date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric', ...options });
}

/** « à l'instant », « il y a 5 min », « il y a 3 h », « il y a 2 j », puis la date. */
export function formatRelativeTime(value: string | number, now = Date.now()): string {
  const time = typeof value === 'number' ? value : new Date(value).getTime();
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

/** Initiales d'un utilisateur (avatar). */
export function initials(name: string | null | undefined, email: string): string {
  const source = name?.trim() || email;
  const parts = source.split(/[\s@._-]+/).filter(Boolean);
  return (parts.slice(0, 2).map((part) => part[0]?.toUpperCase() ?? '').join('') || '?').slice(0, 2);
}

export function plural(count: number, singular: string, pluralForm = `${singular}s`): string {
  return `${formatNumber(count)} ${count > 1 ? pluralForm : singular}`;
}

export const WINE_TYPE_LABELS: Record<string, string> = {
  vin_rouge: 'Rouge',
  vin_blanc: 'Blanc',
  vin_rose: 'Rosé',
  vin_liquoreux: 'Liquoreux',
  vin_effervescent: 'Effervescent',
  champagne: 'Champagne',
  vin_mute: 'Muté',
};

export const OBSERVATION_KIND_LABELS: Record<string, string> = {
  enchere_marteau: 'Enchère (marteau)',
  enchere_frais_inclus: 'Enchère (frais inclus)',
  transaction_bourse: 'Transaction bourse',
  offre_bourse: 'Offre bourse',
  demande_bourse: 'Demande bourse',
  prix_marchand: 'Prix marchand',
  annonce_marketplace: 'Annonce',
  vente_marketplace: 'Vente marketplace',
  vente_plateforme: 'Vente Prestige Bottles',
};

export const RECOMMENDATION_LABELS = { boire: 'À boire', garder: 'À garder', vendre: 'À vendre' } as const;
export const HORIZON_LABELS = { 'ce-trimestre': 'Ce trimestre', '12-mois': 'Sous 12 mois', 'long-terme': 'Long terme' } as const;
export const CONFIDENCE_LEVEL_LABELS = { eleve: 'Élevée', moyen: 'Moyenne', faible: 'Faible' } as const;
export const AUTHENTICITY_LABELS = { ok: 'Aucun signal', 'a-verifier': 'À vérifier', suspect: 'Suspect' } as const;
export const REPORT_STATUS_LABELS = {
  auto: 'Rapport automatique',
  'en-attente-expert': 'En attente d’expertise',
  'certifie-expert': 'Certifié par un expert',
  'rejete-expert': 'Rejeté par l’expert',
} as const;
export const ALERT_SEVERITY_LABELS = {
  critique: 'Critique',
  attention: 'Attention',
  opportunite: 'Opportunité',
  info: 'Info',
} as const;
