import type { WineTypeCode } from '../contract';
import { parseCsv } from '../csv';
import { envInt, envList, envUrl, envValue } from '../env';
import { requestWithRetry } from '../http';
import { normalizeCountry, regionFromText } from '../normalize';
import { isEnvConfigured, missingEnv } from '../registry';
import type { ConnectorOutput, MarketConnector, SyncContext, WineRecord, WineRegionCode } from '../types';

const REQUIRED_ENV = ['LWIN_CSV_URL'];

const LWIN_REGIONS: Record<string, WineRegionCode> = {
  bordeaux: 'Bordeaux',
  burgundy: 'Bourgogne',
  bourgogne: 'Bourgogne',
  champagne: 'Champagne',
  rhone: 'Rhone',
  loire: 'Loire',
  alsace: 'Alsace',
  languedoc: 'Languedoc',
  'languedoc roussillon': 'Languedoc',
  roussillon: 'Languedoc',
  provence: 'Provence',
};

/**
 * Marqueur de champ vide du fichier officiel : le CSV `latest/LWINdatabase.csv`
 * écrit la chaîne `NA` (jamais une cellule vide) pour un titre, une cuvée, une
 * sous-région ou un classement absents. Lu tel quel, il produisait des noms
 * « Chateau Margaux NA », des producteurs « NA Schieferkopf » et une appellation « NA ».
 */
const EMPTY_MARKERS = new Set(['na', 'n/a', 'null', '-']);

function cell(values: Record<string, string>, ...names: string[]): string {
  for (const name of names) {
    const value = values[name]?.trim();
    if (value && !EMPTY_MARKERS.has(value.toLowerCase())) return value;
  }
  return '';
}

/** Type de vin du référentiel depuis TYPE / SUB_TYPE / COLOUR LWIN ; null = hors périmètre. */
export function lwinWineType(type: string, subType: string, colour: string, region: WineRegionCode): WineTypeCode | null {
  const t = type.toLowerCase();
  const sub = subType.toLowerCase();
  const c = colour.toLowerCase();
  if (!/\bwine\b/.test(t)) return null; // spiritueux, bière, cidre, saké…
  if (/fortified/.test(t)) return 'vin_mute'; // Jerez, porto, madère
  if (/sparkling|champagne/.test(sub)) return region === 'Champagne' ? 'champagne' : 'vin_effervescent';
  if (/sweet|dessert|botrytis|ice/.test(sub)) return 'vin_liquoreux';
  if (/^ros/.test(c)) return 'vin_rose';
  if (/white/.test(c)) return 'vin_blanc';
  if (/red/.test(c)) return 'vin_rouge';
  return null;
}

/**
 * Ligne du CSV officiel LWIN → vin du référentiel. Les colonnes sont lues
 * par nom (ordre libre). Seuls les vins (fortifiés compris) au statut actif
 * sont gardés ; spiritueux et références obsolètes sont refusés.
 */
export function mapLwinRow(values: Record<string, string>): WineRecord | { reason: string } {
  const lwin = cell(values, 'lwin', 'lwin7', 'lwin_7');
  if (!/^\d{7}$/.test(lwin)) return { reason: 'lwin_invalide' };
  const status = cell(values, 'status').toLowerCase();
  if (status && !['live', 'active', 'actif'].includes(status)) return { reason: 'lwin_obsolete' };

  const countryName = cell(values, 'country');
  const country = normalizeCountry(countryName);
  if (!country) return { reason: 'pays_inconnu' };
  const regionText = cell(values, 'region');
  const subRegion = cell(values, 'sub_region', 'subregion');
  // La sous-région précise la région (Espagne : « Castilla y Leon » / « Ribera del Duero »).
  const region: WineRegionCode =
    (country === 'FR' ? LWIN_REGIONS[regionText.toLowerCase().replace(/[^a-z ]/g, ' ').trim()] : undefined) ??
    regionFromText(`${regionText} ${subRegion}`, country);

  const wineType = lwinWineType(cell(values, 'type'), cell(values, 'sub_type', 'subtype'), cell(values, 'colour', 'color'), region);
  if (!wineType) return { reason: 'type_hors_perimetre' };

  const producerTitle = cell(values, 'producer_title');
  const producerName = cell(values, 'producer_name', 'producer');
  const producer = [producerTitle, producerName].filter(Boolean).join(' ').trim();
  const displayName = cell(values, 'display_name');
  const wine = cell(values, 'wine');
  const name = (producer ? [producer, wine].filter(Boolean).join(' ') : displayName).trim();
  if (!name || !producer) return { reason: 'ligne_invalide' };

  return {
    name: name.slice(0, 200),
    producer: { name: producer.slice(0, 200), region, country },
    appellation: subRegion ? { name: subRegion.slice(0, 200), region, country, designation: cell(values, 'designation') || null } : null,
    lwin7: lwin,
    wineType: wineType === 'champagne' && region !== 'Champagne' ? 'vin_effervescent' : wineType,
    region,
    country,
    classification: cell(values, 'classification') || null,
    metadata: { lwin_display_name: displayName || null },
  };
}

/**
 * Connecteur `lwin` : import du CSV officiel (licence Creative Commons) depuis
 * `LWIN_CSV_URL`. Mode `LWIN_IMPORT_MODE=connus` (défaut) : n'enrichit que les
 * vins de producteurs déjà au référentiel ; `tous` : crée aussi les
 * producteurs, dans la limite de `LWIN_MAX_ROWS` lignes par synchronisation.
 * `LWIN_COUNTRIES` (codes ou noms de pays, séparés par des virgules) restreint
 * l'import à ces pays, avant le plafond.
 */
export class LwinConnector implements MarketConnector {
  readonly id = 'lwin';
  readonly phase = 'referentiel' as const;

  isConfigured(): boolean {
    return isEnvConfigured(REQUIRED_ENV);
  }

  missingConfiguration(): string[] {
    return missingEnv(REQUIRED_ENV);
  }

  async fetch(ctx: SyncContext): Promise<ConnectorOutput> {
    const url = envUrl('LWIN_CSV_URL', '');
    if (!/^https:\/\//.test(url)) throw new Error('LWIN_CSV_URL doit être une URL https');
    const response = await requestWithRetry(url, { headers: { Accept: 'text/csv, text/plain, */*' } }, {
      fetch: ctx.fetch,
      sleep: ctx.sleep,
      deadline: ctx.deadline,
      timeoutMs: 45_000,
      retries: 1,
    });
    const table = parseCsv(await response.text());
    const maxRows = envInt('LWIN_MAX_ROWS', 20_000, 1, 500_000);
    // Filtre pays appliqué avant le plafond : `LWIN_COUNTRIES=ES` garde jusqu'à
    // `LWIN_MAX_ROWS` vins espagnols, au lieu des premières lignes du fichier.
    const requested = envList('LWIN_COUNTRIES');
    const unknown = requested.filter((value) => !normalizeCountry(value));
    // Une valeur illisible désactiverait le filtre en silence : refus explicite.
    if (unknown.length > 0) throw new Error(`LWIN_COUNTRIES contient des pays inconnus : ${unknown.join(', ')}`);
    const countries = new Set(requested.map(normalizeCountry));
    const wines: WineRecord[] = [];
    const rejected: { reason: string }[] = [];
    for (const row of table.rows) {
      const mapped = mapLwinRow(row.values);
      if ('reason' in mapped) rejected.push({ reason: mapped.reason });
      else if (countries.size > 0 && !countries.has(mapped.country)) rejected.push({ reason: 'pays_non_retenu' });
      else if (wines.length < maxRows) wines.push(mapped);
    }
    const mode = (envValue('LWIN_IMPORT_MODE') ?? 'connus').toLowerCase();
    return {
      itemsFetched: table.rows.length,
      wines,
      createProducers: mode === 'tous',
      rejected,
      partial: wines.length >= maxRows && table.rows.length - rejected.length > maxRows,
    };
  }
}
