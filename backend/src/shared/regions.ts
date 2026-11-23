/**
 * Source unique des régions viticoles (#197, docs/taxonomie-regions.md).
 *
 * Les codes sont les valeurs de l'enum SQL `public.wine_region` : ASCII, sans
 * espace ni accent, car ils forment aussi le code d'indice `PB-<CODE>`.
 * Ajouter une région = l'ajouter ici ET à l'enum par une migration
 * (`alter type public.wine_region add value … before 'Autre'`).
 *
 * Fichier de données sans aucun import : il est lu par le backend, par le site
 * (`@/backend/src/shared/regions`) et par l'app mobile (Metro, voir
 * `mobile/metro.config.js`).
 */

/** Pays couverts par des régions, dans l'ordre d'affichage des filtres « pays, puis région ». */
export const COUNTRY_LABELS = {
  FR: { fr: 'France', es: 'Francia' },
  ES: { fr: 'Espagne', es: 'España' },
} as const;

export type RegionCountry = keyof typeof COUNTRY_LABELS;
export const REGION_COUNTRIES = Object.keys(COUNTRY_LABELS) as RegionCountry[];

export interface RegionInfo {
  /** Pays ISO 3166-1 alpha-2 ; null pour `Autre`, qui regroupe plusieurs pays. */
  country: RegionCountry | null;
  label: { fr: string; es: string };
  /** Couleur des graphiques (hex). */
  color: string;
}

export const REGION_INFO = {
  Bordeaux: { country: 'FR', label: { fr: 'Bordeaux', es: 'Burdeos' }, color: '#7A1E2C' },
  Bourgogne: { country: 'FR', label: { fr: 'Bourgogne', es: 'Borgoña' }, color: '#C9A86A' },
  Champagne: { country: 'FR', label: { fr: 'Champagne', es: 'Champaña' }, color: '#6F7D4E' },
  Rhone: { country: 'FR', label: { fr: 'Vallée du Rhône', es: 'Valle del Ródano' }, color: '#B23A48' },
  Loire: { country: 'FR', label: { fr: 'Loire', es: 'Loira' }, color: '#3B6E8F' },
  Alsace: { country: 'FR', label: { fr: 'Alsace', es: 'Alsacia' }, color: '#7C5C99' },
  Languedoc: { country: 'FR', label: { fr: 'Languedoc', es: 'Languedoc' }, color: '#C2703D' },
  Provence: { country: 'FR', label: { fr: 'Provence', es: 'Provenza' }, color: '#D98BA3' },
  Rioja: { country: 'ES', label: { fr: 'Rioja', es: 'Rioja' }, color: '#A3195B' },
  RiberaDelDuero: { country: 'ES', label: { fr: 'Ribera del Duero', es: 'Ribera del Duero' }, color: '#1F7A6A' },
  Priorat: { country: 'ES', label: { fr: 'Priorat', es: 'Priorat' }, color: '#3F4FA8' },
  Toro: { country: 'ES', label: { fr: 'Toro', es: 'Toro' }, color: '#7B3F1D' },
  CastillaYLeon: { country: 'ES', label: { fr: 'Castilla y León', es: 'Castilla y León' }, color: '#4E9A3E' },
  Jerez: { country: 'ES', label: { fr: 'Jerez', es: 'Jerez' }, color: '#E0A800' },
  Penedes: { country: 'ES', label: { fr: 'Penedès', es: 'Penedès' }, color: '#2A9DB8' },
  Cava: { country: 'ES', label: { fr: 'Cava', es: 'Cava' }, color: '#7FD1C4' },
  Bierzo: { country: 'ES', label: { fr: 'Bierzo', es: 'Bierzo' }, color: '#C04BB0' },
  RiasBaixas: { country: 'ES', label: { fr: 'Rías Baixas', es: 'Rías Baixas' }, color: '#2E8B57' },
  EspagneAutre: {
    country: 'ES',
    label: { fr: "Autres régions d'Espagne", es: 'Otras regiones de España' },
    color: '#64605A',
  },
  Autre: { country: null, label: { fr: 'Autres régions', es: 'Otras regiones' }, color: '#9CA3AF' },
} as const satisfies Record<string, RegionInfo>;

export type Region = keyof typeof REGION_INFO;

/** Codes dans l'ordre de l'enum SQL (`Autre` en dernier). */
export const REGIONS = Object.keys(REGION_INFO) as Region[];

/** Libellé affiché ; un code inconnu est rendu tel quel. */
export function regionLabel(region: string, lang: 'fr' | 'es' = 'fr'): string {
  return (REGION_INFO as Record<string, RegionInfo>)[region]?.label[lang] ?? region;
}

/** Pays d'une région ; null pour `Autre` et pour un code inconnu. */
export function regionCountry(region: string): RegionCountry | null {
  return (REGION_INFO as Record<string, RegionInfo>)[region]?.country ?? null;
}

/** Régions d'un pays, dans l'ordre de `REGIONS`. */
export function regionsOfCountry(country: RegionCountry): Region[] {
  return REGIONS.filter((region) => REGION_INFO[region].country === country);
}

/** Couleur de graphique ; celle de `Autre` pour un code inconnu. */
export function regionColor(region: string): string {
  return ((REGION_INFO as Record<string, RegionInfo>)[region] ?? REGION_INFO.Autre).color;
}
