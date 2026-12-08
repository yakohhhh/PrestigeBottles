import { buyerPremiumPctInclVat } from './canonical';
import type { ImportRow, ObservationKind } from './contract';
import { parseCsv } from './csv';
import {
  isObservationKind,
  isWineTypeCode,
  normalizeCountry,
  normalizeCurrency,
  parseFormat,
  parseVintage,
  parseVolumeMl,
} from './normalize';
import type { RawObservation } from './types';

/** Colonnes du gabarit `docs/templates/market-observations.csv`, dans l'ordre. */
export const TEMPLATE_COLUMNS = [
  'wine_name',
  'producer',
  'vintage',
  'region',
  'wine_type',
  'kind',
  'price',
  'currency',
  'format',
  'volume_ml',
  'lot_quantity',
  'includes_buyer_premium',
  'buyer_premium_pct',
  'observed_at',
  'country',
  'venue',
  'sale_name',
  'lot_number',
  'url',
  'provenance',
  'external_ref',
  'lwin',
  'license',
  // Colonnes facultatives du schéma canonique (docs/pipeline-donnees.md).
  'appellation',
  'condition_ullage',
  'condition_label',
  'condition_capsule',
  // TVA sur les frais acheteur quand `buyer_premium_pct` est publié HT.
  'buyer_premium_vat_pct',
] as const;

export const REQUIRED_COLUMNS = ['wine_name', 'vintage', 'kind', 'price', 'observed_at', 'license'] as const;

/** Borne d'un import (un fichier plus gros se découpe en plusieurs envois). */
export const MAX_IMPORT_ROWS = 5000;

export interface TemplateParseResult {
  observations: RawObservation[];
  errors: { line: number; reason: string }[];
  /** Lignes lues (valides ou non). */
  total: number;
}

export interface TemplateParseOptions {
  /** Natures autorisées pour la source (colonne `produces` de `market_sources`). */
  allowedKinds?: readonly ObservationKind[];
  now?: Date;
  /** Lieu par défaut (nom de la maison de ventes pour un flux licencié). */
  defaultVenue?: string;
}

type Cell = string | number | boolean | null | undefined;

function text(value: Cell): string | undefined {
  if (value === null || value === undefined) return undefined;
  const result = String(value).trim();
  return result === '' ? undefined : result;
}

/** « 1 234,50 », « 1234.5 », « 1,234.50 » → nombre ; NaN si illisible. */
export function parseDecimal(value: Cell): number {
  if (typeof value === 'number') return value;
  const raw = text(value);
  if (!raw) return NaN;
  let clean = raw.replace(/[\s €$£]/g, '');
  if (clean.includes(',') && clean.includes('.')) clean = clean.replace(/,/g, '');
  else if (clean.includes(',')) clean = clean.replace(',', '.');
  return /^-?\d+(\.\d+)?$/.test(clean) ? Number(clean) : NaN;
}

function parseBoolean(value: Cell): boolean | null | 'invalide' {
  if (typeof value === 'boolean') return value;
  const raw = text(value)?.toLowerCase();
  if (raw === undefined) return null;
  if (['true', '1', 'oui', 'yes', 'vrai', 'o', 'y'].includes(raw)) return true;
  if (['false', '0', 'non', 'no', 'faux', 'n'].includes(raw)) return false;
  return 'invalide';
}

/**
 * Valide une ligne du gabarit. Renvoie l'observation brute ou le motif de
 * refus (message lisible, en français, sans donnée sensible).
 */
export function parseTemplateRow(
  row: Record<string, Cell>,
  line: number,
  options: TemplateParseOptions = {},
): RawObservation | { error: string } {
  const now = options.now ?? new Date();
  const wineName = text(row.wine_name);
  if (!wineName || wineName.length > 200) return { error: 'wine_name requis (200 caractères max)' };

  const vintage = parseVintage(text(row.vintage), now);
  if (!vintage) return { error: 'vintage doit être une année plausible sur 4 chiffres ou « NV »' };

  const kind = text(row.kind);
  if (!isObservationKind(kind)) return { error: `kind inconnu (${kind ?? 'vide'})` };
  if (options.allowedKinds && !options.allowedKinds.includes(kind)) {
    return { error: `kind « ${kind} » non autorisé pour cette source` };
  }

  const price = parseDecimal(row.price);
  if (!Number.isFinite(price) || price <= 0 || price > 10_000_000) return { error: 'price doit être un nombre positif' };

  const currency = text(row.currency) ? normalizeCurrency(text(row.currency)) : 'EUR';
  if (!currency) return { error: 'currency doit être un code ISO 4217 (EUR, USD, GBP…)' };

  const formatText = text(row.format);
  const format = formatText ? parseFormat(formatText) : null;
  if (formatText && !format) return { error: `format inconnu (${formatText})` };
  let volumeMl: number | null = null;
  const volumeText = text(row.volume_ml);
  if (volumeText) {
    const numeric = parseDecimal(volumeText);
    volumeMl = Number.isFinite(numeric) ? Math.round(numeric) : parseVolumeMl(volumeText);
    if (!volumeMl || volumeMl < 187 || volumeMl > 30_000) return { error: 'volume_ml doit être compris entre 187 et 30000' };
  }

  const lotText = text(row.lot_quantity);
  const lotQuantity = lotText ? parseDecimal(lotText) : 1;
  if (!Number.isInteger(lotQuantity) || lotQuantity < 1 || lotQuantity > 10_000) {
    return { error: 'lot_quantity doit être un entier entre 1 et 10000' };
  }

  const includesBuyerPremium = parseBoolean(row.includes_buyer_premium);
  if (includesBuyerPremium === 'invalide') return { error: 'includes_buyer_premium doit valoir true ou false' };

  const premiumText = text(row.buyer_premium_pct);
  const publishedPremiumPct = premiumText ? parseDecimal(premiumText) : null;
  const premiumVatText = text(row.buyer_premium_vat_pct);
  const premiumVatPct = premiumVatText ? parseDecimal(premiumVatText) : null;
  if (premiumVatPct !== null && (!Number.isFinite(premiumVatPct) || premiumVatPct < 0 || premiumVatPct > 30)) {
    return { error: 'buyer_premium_vat_pct doit être compris entre 0 et 30' };
  }
  if (premiumVatPct !== null && publishedPremiumPct === null) return { error: 'buyer_premium_vat_pct exige buyer_premium_pct' };
  // Taux TTC par défaut ; publié HT avec sa TVA, il est ramené au taux TTC.
  const buyerPremiumPct = publishedPremiumPct === null ? null : buyerPremiumPctInclVat(publishedPremiumPct, premiumVatPct);
  if (buyerPremiumPct !== null && (!Number.isFinite(buyerPremiumPct) || buyerPremiumPct < 0 || buyerPremiumPct > 60)) {
    return { error: 'buyer_premium_pct doit être compris entre 0 et 60' };
  }

  const observedText = text(row.observed_at);
  const observed = observedText ? new Date(observedText) : null;
  if (!observed || Number.isNaN(observed.getTime())) return { error: 'observed_at doit être une date ISO 8601 (AAAA-MM-JJ)' };
  if (observed.getTime() > now.getTime() + 86_400_000) return { error: 'observed_at est dans le futur' };

  const countryText = text(row.country);
  const country = countryText ? normalizeCountry(countryText) : null;
  if (countryText && !country) return { error: 'country doit être un code ISO 3166 à 2 lettres' };

  const url = text(row.url);
  if (url && !/^https:\/\/[^\s]+$/.test(url)) return { error: 'url doit commencer par https://' };

  const wineType = text(row.wine_type);
  if (wineType && !isWineTypeCode(wineType)) return { error: `wine_type inconnu (${wineType})` };

  const lwin = text(row.lwin);
  if (lwin && !/^\d{7}(\d{4})?$/.test(lwin)) return { error: 'lwin doit être un LWIN-7 ou LWIN-11' };

  const license = text(row.license);
  if (!license) return { error: "license requis (référence du droit d'usage)" };

  const condition = {
    ullage: text(row.condition_ullage)?.slice(0, 100) ?? null,
    label: text(row.condition_label)?.slice(0, 100) ?? null,
    capsule: text(row.condition_capsule)?.slice(0, 100) ?? null,
  };

  return {
    wineName,
    producer: text(row.producer) ?? null,
    vintage,
    region: text(row.region) ?? null,
    appellation: text(row.appellation)?.slice(0, 200) ?? null,
    wineType: (wineType as ImportRow['wine_type']) ?? null,
    condition: condition.ullage || condition.label || condition.capsule ? condition : null,
    kind,
    price,
    currency,
    format,
    volumeMl,
    lotQuantity,
    includesBuyerPremium,
    buyerPremiumPct,
    observedAt: observed.toISOString(),
    country,
    venue: text(row.venue) ?? options.defaultVenue ?? null,
    saleName: text(row.sale_name) ?? null,
    lotNumber: text(row.lot_number) ?? null,
    url: url ?? null,
    provenance: text(row.provenance) ?? null,
    externalRef: text(row.external_ref) ?? null,
    license: license.slice(0, 500),
    lwin: lwin ?? null,
    line,
  };
}

function collect(rows: { line: number; values: Record<string, Cell> }[], options: TemplateParseOptions): TemplateParseResult {
  const observations: RawObservation[] = [];
  const errors: { line: number; reason: string }[] = [];
  for (const [index, { line, values }] of rows.entries()) {
    if (index >= MAX_IMPORT_ROWS) {
      errors.push({ line, reason: `au-delà de ${MAX_IMPORT_ROWS} lignes : découper le fichier` });
      continue;
    }
    const parsed = parseTemplateRow(values, line, options);
    if ('error' in parsed) errors.push({ line, reason: parsed.error });
    else observations.push(parsed);
  }
  return { observations, errors, total: rows.length };
}

/** CSV au format modèle (en-têtes du gabarit, ordre libre, `,` ou `;`). */
export function parseTemplateCsv(content: string, options: TemplateParseOptions = {}): TemplateParseResult {
  const table = parseCsv(content);
  const missing = REQUIRED_COLUMNS.filter((column) => !table.headers.includes(column));
  if (missing.length) {
    return { observations: [], errors: [{ line: 0, reason: `colonnes manquantes : ${missing.join(', ')}` }], total: 0 };
  }
  return collect(table.rows, options);
}

/** JSON au format modèle : tableau d'ImportRow (ou `{ "rows": [...] }`). */
export function parseTemplateJson(content: string | unknown, options: TemplateParseOptions = {}): TemplateParseResult {
  let data: unknown = content;
  if (typeof content === 'string') {
    try {
      data = JSON.parse(content.replace(/^﻿/, ''));
    } catch {
      return { observations: [], errors: [{ line: 0, reason: 'JSON invalide' }], total: 0 };
    }
  }
  const list = Array.isArray(data)
    ? data
    : data && typeof data === 'object'
      ? ((data as Record<string, unknown>).rows ?? (data as Record<string, unknown>).items ?? (data as Record<string, unknown>).data)
      : undefined;
  if (!Array.isArray(list)) {
    return { observations: [], errors: [{ line: 0, reason: 'un tableau de lignes est attendu' }], total: 0 };
  }
  const rows = list.map((item, index) => ({
    line: index + 1,
    values: item && typeof item === 'object' && !Array.isArray(item) ? (item as Record<string, Cell>) : {},
  }));
  return collect(rows, options);
}

export function parseTemplate(format: 'csv' | 'json', content: string, options: TemplateParseOptions = {}): TemplateParseResult {
  return format === 'csv' ? parseTemplateCsv(content, options) : parseTemplateJson(content, options);
}
