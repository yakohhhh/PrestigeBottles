import { BadRequestException, ConflictException } from '@nestjs/common';
import type { SupabaseClient } from '@supabase/supabase-js';
import { assertDb, supabaseAdmin } from './supabase-admin';

/**
 * Outils communs aux dépôts Supabase (PostgREST). Le client est obtenu à
 * chaque requête (`DbProvider`) : un dépôt construit sans configuration
 * complète échoue à l'usage, pas au démarrage du serveur.
 */
export type DbProvider = () => SupabaseClient;

export const defaultDb: DbProvider = () => supabaseAdmin();

export const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Un identifiant qui n'est pas un UUID ne peut désigner aucune ligne (évite une erreur SQL 22P02). */
export function isUuid(value: string): boolean {
  return UUID_PATTERN.test(value);
}

/** PostgREST renvoie 416 (PGRST103) quand la page demandée dépasse la dernière ligne. */
export const RANGE_NOT_SATISFIABLE = 'PGRST103';

/** Lignes renvoyées au plus par requête (`max-rows` par défaut de Supabase). */
export const MAX_ROWS_PER_REQUEST = 1000;

export interface DbError {
  message: string;
  code?: string;
  details?: string | null;
}

export interface DbResult<T> {
  data: T;
  error: DbError | null;
  count?: number | null;
}

/**
 * Erreur PostgREST → exception HTTP : contrainte d'unicité → 409, contrainte
 * de validation ou référence inconnue → 400, le reste → 500 via `assertDb`
 * (le détail SQL reste dans les logs).
 */
export function unwrap<T>(result: DbResult<T>, context: string): T {
  const code = result.error?.code;
  if (code === '23505') {
    console.warn(`[database] ${context}: conflit d'unicité`, result.error?.details ?? '');
    throw new ConflictException('Cette valeur est déjà utilisée');
  }
  if (code && ['23502', '23503', '23514', '22001', '22003', '22P02'].includes(code)) {
    console.warn(`[database] ${context}:`, code, result.error?.message);
    throw new BadRequestException('Données refusées : une contrainte de la base n’est pas respectée');
  }
  return assertDb(result as { data: T; error: { message: string; code?: string } | null }, context);
}

/** Horodatage Postgres (`…+00:00`, microsecondes) → ISO JavaScript stable (`…Z`). */
export function toIso(value: string | null | undefined): string {
  if (!value) return new Date(0).toISOString();
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? value : parsed.toISOString();
}

/** `numeric` peut arriver en chaîne selon la configuration PostgREST. */
export function toNumber(value: unknown): number {
  return typeof value === 'number' ? value : Number(value ?? 0);
}

export function toOptionalNumber(value: unknown): number | undefined {
  return value === null || value === undefined ? undefined : toNumber(value);
}

export function pageBounds(page: number, pageSize: number): { from: number; to: number } {
  const from = (page - 1) * pageSize;
  return { from, to: from + pageSize - 1 };
}

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export function toPage<T>(items: T[], total: number, page: number, pageSize: number): Page<T> {
  return { items, total, page, pageSize, totalPages: Math.max(1, Math.ceil(total / pageSize)) };
}

/**
 * Page d'une liste filtrée : une seule requête (lignes + `count=exact`), et un
 * comptage seul si la page demandée est au-delà de la fin (réponse 416).
 */
export async function fetchPage<Row>(
  rows: () => PromiseLike<DbResult<Row[] | null>>,
  countOnly: () => PromiseLike<DbResult<unknown>>,
  context: string,
): Promise<{ rows: Row[]; total: number }> {
  const result = await rows();
  if (result.error?.code === RANGE_NOT_SATISFIABLE) {
    const counted = await countOnly();
    unwrap(counted, `${context} (comptage)`);
    return { rows: [], total: counted.count ?? 0 };
  }
  const data = unwrap(result, context) ?? [];
  return { rows: data, total: result.count ?? data.length };
}

/** Toutes les lignes d'une requête, par tranches (au-delà de la limite `max-rows`). */
export async function fetchAll<Row>(
  chunk: (from: number, to: number) => PromiseLike<DbResult<Row[] | null>>,
  context: string,
): Promise<Row[]> {
  const all: Row[] = [];
  for (let from = 0; ; from += MAX_ROWS_PER_REQUEST) {
    const rows = unwrap(await chunk(from, from + MAX_ROWS_PER_REQUEST - 1), context) ?? [];
    all.push(...rows);
    if (rows.length < MAX_ROWS_PER_REQUEST) return all;
  }
}

// ─── Recherche insensible aux accents et à la casse ─────────────────────────

/** Minuscules sans diacritiques : « Château » → « chateau ». */
export function foldText(value: string): string {
  return value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

const ACCENT_CLASSES: Record<string, string> = {
  a: 'aàáâãäåAÀÁÂÃÄÅ',
  c: 'cçCÇ',
  e: 'eéèêëEÉÈÊË',
  i: 'iìíîïIÌÍÎÏ',
  n: 'nñNÑ',
  o: 'oòóôõöøOÒÓÔÕÖØ',
  u: 'uùúûüUÙÚÛÜ',
  y: 'yýÿYÝŸ',
};

/**
 * Expression régulière POSIX (opérateur PostgREST `imatch`, `~*`) qui trouve
 * le texte saisi quels que soient les accents : « chateau » trouve « Château ».
 * Seuls lettres, chiffres, espaces, tirets et apostrophes sont conservés : la
 * saisie ne peut injecter ni métacaractère ni syntaxe de filtre PostgREST.
 * Renvoie `null` si rien de cherchable ne reste.
 */
export function accentInsensitivePattern(needle: string): string | null {
  const base = foldText(needle)
    .replace(/[^a-z0-9'’\- ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!base) return null;
  return Array.from(base, (char) => {
    if (ACCENT_CLASSES[char]) return `[${ACCENT_CLASSES[char]}]`;
    if (char === ' ' || char === '-') return '[- ]';
    if (char === "'" || char === '’') return "['’]";
    return char;
  }).join('');
}

/** Filtre `or=(…)` : la valeur est entre guillemets (elle ne contient ni `"` ni `\`). */
export function anyColumnMatches(columns: readonly string[], pattern: string): string {
  return columns.map((column) => `${column}.imatch."${pattern}"`).join(',');
}
