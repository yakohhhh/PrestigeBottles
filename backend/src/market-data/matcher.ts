import { agingMentionCompatible, agingMentionOf } from './aging-mention';
import { matchKey } from './normalize';
import type { WineIndexEntry, WineSearchHit } from './store';

/** Similarité trigramme minimale pour accepter un appariement approché. */
export const FUZZY_MATCH_THRESHOLD = 0.6;
/** Écart minimal avec le second candidat (sinon ambigu → non apparié). */
export const FUZZY_MATCH_MARGIN = 0.05;

export type MatchMethod = 'code-barres' | 'lwin' | 'exact' | 'trigram';

export interface WineMatch {
  wineId: string;
  /** Renseigné quand le LWIN-11 désigne directement le millésime. */
  wineVintageId?: string;
  confidence: number;
  method: MatchMethod;
}

export interface MatchInput {
  wineName: string;
  producer?: string | null;
  lwin?: string | null;
  /** EAN / GTIN : prioritaire (identifiant exact du produit). */
  barcode?: string | null;
}

type SearchFn = (query: string, limit: number) => Promise<WineSearchHit[]>;

function tokenOverlap(a: string, b: string): number {
  const left = matchKey(a).split(' ').filter((t) => t.length > 2);
  if (left.length === 0) return 1;
  const right = new Set(matchKey(b).split(' '));
  return left.filter((t) => right.has(t)).length / left.length;
}

/** Code-barres normalisé (chiffres, EAN-8 / UPC-A / EAN-13 / GTIN-14), sinon null. */
export function normalizeBarcode(value: string | null | undefined): string | null {
  const code = value?.replace(/\s+/g, '') ?? '';
  return /^\d{8}$|^\d{12,14}$/.test(code) ? code : null;
}

/**
 * Appariement d'un libellé de source au référentiel `wines` :
 * 0. code-barres connu (`wines.metadata.barcodes`) ;
 * 1. LWIN (11 puis 7 chiffres) ;
 * 2. clé normalisée exacte (nom, producteur + nom, alias), départagée par le
 *    producteur s'il est connu ;
 * 3. recherche trigramme `search_wines` avec seuil de confiance et marge sur
 *    le second candidat, parmi les vins de même mention de vieillissement que
 *    le libellé (une Reserva n'est pas une Gran Reserva). En dessous : non
 *    apparié (jamais deviné).
 */
export class WineMatcher {
  private readonly byKey = new Map<string, WineIndexEntry[]>();
  private readonly byLwin7 = new Map<string, WineIndexEntry>();
  private readonly byLwin11 = new Map<string, { entry: WineIndexEntry; vintageId: string }>();
  private readonly byId = new Map<string, WineIndexEntry>();
  private readonly byBarcode = new Map<string, WineIndexEntry>();
  private readonly cache = new Map<string, WineMatch | null>();

  constructor(
    index: WineIndexEntry[],
    private readonly search: SearchFn,
  ) {
    for (const entry of index) this.add(entry);
  }

  static keysFor(entry: Pick<WineIndexEntry, 'name' | 'producerName' | 'aliases'>): string[] {
    const name = matchKey(entry.name);
    const producer = matchKey(entry.producerName);
    const keys = new Set([name, ...entry.aliases.map(matchKey)]);
    if (producer && !name.includes(producer)) keys.add(`${producer} ${name}`);
    keys.delete('');
    return [...keys];
  }

  add(entry: WineIndexEntry): void {
    this.byId.set(entry.wineId, entry);
    for (const key of WineMatcher.keysFor(entry)) {
      const list = this.byKey.get(key) ?? [];
      if (!list.some((e) => e.wineId === entry.wineId)) list.push(entry);
      this.byKey.set(key, list);
    }
    if (entry.lwin7) this.byLwin7.set(entry.lwin7, entry);
    for (const barcode of entry.barcodes ?? []) {
      const code = normalizeBarcode(barcode);
      if (code) this.byBarcode.set(code, entry);
    }
    for (const vintage of entry.vintages) {
      if (vintage.lwin11) this.byLwin11.set(vintage.lwin11, { entry, vintageId: vintage.id });
    }
    this.cache.clear();
  }

  entry(wineId: string): WineIndexEntry | undefined {
    return this.byId.get(wineId);
  }

  /** Vin portant ce code-barres, s'il est connu. */
  byBarcodeCode(barcode: string | null | undefined): WineIndexEntry | undefined {
    const code = normalizeBarcode(barcode);
    return code ? this.byBarcode.get(code) : undefined;
  }

  /** Entrées du référentiel d'un producteur (appariement des produits à code-barres). */
  entriesOfProducer(producerId: string): WineIndexEntry[] {
    return [...this.byId.values()].filter((entry) => entry.producerId === producerId);
  }

  /** Rattache un code-barres à un vin connu (appariements suivants). */
  addBarcode(wineId: string, barcode: string): void {
    const entry = this.byId.get(wineId);
    const code = normalizeBarcode(barcode);
    if (!entry || !code) return;
    entry.barcodes = [...new Set([...(entry.barcodes ?? []), code])];
    this.byBarcode.set(code, entry);
    this.cache.clear();
  }

  /** `fuzzy: false` : LWIN et clé exacte seulement (référentiel, gros volumes). */
  async match(input: MatchInput, options: { fuzzy?: boolean } = {}): Promise<WineMatch | null> {
    const byBarcode = this.byBarcodeCode(input.barcode);
    if (byBarcode) return { wineId: byBarcode.wineId, confidence: 1, method: 'code-barres' };
    const lwin = input.lwin?.trim();
    if (lwin && /^\d{11}$/.test(lwin) && this.byLwin11.has(lwin)) {
      const hit = this.byLwin11.get(lwin)!;
      return { wineId: hit.entry.wineId, wineVintageId: hit.vintageId, confidence: 1, method: 'lwin' };
    }
    if (lwin && /^\d{7}/.test(lwin)) {
      const entry = this.byLwin7.get(lwin.slice(0, 7));
      if (entry) return { wineId: entry.wineId, confidence: 1, method: 'lwin' };
    }

    if (options.fuzzy === false) return this.exact(input);
    const cacheKey = `${matchKey(input.producer ?? '')}|${matchKey(input.wineName)}`;
    if (this.cache.has(cacheKey)) return this.cache.get(cacheKey) ?? null;
    const result = this.exact(input) ?? (await this.fuzzy(input));
    this.cache.set(cacheKey, result);
    return result;
  }

  private exact(input: MatchInput): WineMatch | null {
    const name = matchKey(input.wineName);
    const producer = input.producer ? matchKey(input.producer) : '';
    const keys = [name];
    if (producer && !name.includes(producer)) keys.unshift(`${producer} ${name}`);
    for (const key of keys) {
      let candidates = this.byKey.get(key) ?? [];
      if (candidates.length > 1 && producer) {
        candidates = candidates.filter((c) => tokenOverlap(c.producerName, producer) >= 0.5);
      }
      if (candidates.length === 1) return { wineId: candidates[0].wineId, confidence: 1, method: 'exact' };
    }
    return null;
  }

  private async fuzzy(input: MatchInput): Promise<WineMatch | null> {
    const queries = [matchKey(input.wineName)];
    if (input.producer && !queries[0].includes(matchKey(input.producer))) queries.push(`${matchKey(input.producer)} ${queries[0]}`);
    let hits: WineSearchHit[] = [];
    for (const query of queries) {
      if (query.length < 3) continue;
      hits.push(...(await this.search(query, 5)));
    }
    // Meilleure similarité par vin de mention compatible, triée.
    const best = new Map<string, WineSearchHit>();
    for (const hit of hits) if ((best.get(hit.wineId)?.similarity ?? -1) < hit.similarity) best.set(hit.wineId, hit);
    hits = [...best.values()]
      .filter((hit) => agingMentionCompatible(input.wineName, this.byId.get(hit.wineId)?.agingMention ?? agingMentionOf(hit.wineName)))
      .sort((a, b) => b.similarity - a.similarity);
    const [first, second] = hits;
    if (!first || first.similarity < FUZZY_MATCH_THRESHOLD) return null;
    if (second && first.similarity - second.similarity < FUZZY_MATCH_MARGIN) return null;
    if (input.producer && first.producerName && tokenOverlap(input.producer, `${first.producerName} ${first.wineName}`) < 0.5) {
      return null;
    }
    return { wineId: first.wineId, confidence: Math.min(0.99, Math.round(first.similarity * 1000) / 1000), method: 'trigram' };
  }

  /** Millésime connu du vin, ou créé via `ensure` (vin déjà au référentiel uniquement). */
  async vintageId(
    wineId: string,
    vintage: string,
    ensure: (wineId: string, vintage: string) => Promise<string>,
  ): Promise<string> {
    const entry = this.byId.get(wineId);
    const known = entry?.vintages.find((v) => v.vintage === vintage);
    if (known) return known.id;
    const id = await ensure(wineId, vintage);
    entry?.vintages.push({ id, vintage, lwin11: null });
    return id;
  }
}
