import { randomUUID } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { MemoryMarketStore, trigramSimilarity } from '../memory-store';
import { normalizeWineName } from '../normalize';
import { SOURCE_REGISTRY } from '../registry';

/**
 * Base Supabase SIMULÉE pour mesurer et tester `SupabaseMarketStore` sans
 * réseau : tables en mémoire, sous-ensemble de PostgREST utilisé par le
 * stockage des données de marché (filtres `eq`, `lt`, `in`…, tri, pages,
 * `upsert … on conflict`, sélection `alias:raw->>clé`, jointure `producers(name)`,
 * `search_wines`, `refresh_market_indices`).
 *
 * Chaque requête (un aller-retour HTTP vers PostgREST en production) est
 * journalisée dans `requests` et signalée à `onRequest` : les tests y avancent
 * une horloge simulée (30 à 80 ms par requête) pour reproduire le budget de la
 * fonction cron. Ce n'est pas un Postgres : seules les contraintes d'unicité
 * utiles aux tests sont vérifiées.
 */

type Row = Record<string, unknown>;
type Operation = 'select' | 'insert' | 'upsert' | 'update' | 'delete' | 'rpc';

export interface SimulatedRequest {
  table: string;
  operation: Operation;
  /** Lignes envoyées (écriture) ou rendues (lecture). */
  rows: number;
}

/** Clés uniques par table (colonnes), comme dans les migrations. */
const UNIQUE_KEYS: Record<string, string[][]> = {
  market_sources: [['id']],
  sync_runs: [['id']],
  fx_rates: [['currency', 'rate_date']],
  producers: [['id'], ['slug']],
  appellations: [['id'], ['slug']],
  wines: [['id'], ['slug']],
  wine_vintages: [['id'], ['wine_id', 'vintage'], ['lwin11']],
  market_observations: [['id'], ['dedup_key']],
  wine_market_summary: [['wine_vintage_id']],
  wine_valuations: [['id'], ['wine_vintage_id', 'evidence_hash']],
};

function defaults(table: string, now: string): Row {
  switch (table) {
    case 'sync_runs':
      return { id: randomUUID(), status: 'en_cours', started_at: now, finished_at: null, error: null, steps: [], rejection_reasons: {} };
    case 'market_observations':
      return { id: randomUUID(), excluded: false, exclusion_reason: null, ingested_at: now, raw: {} };
    case 'wine_vintages':
      return { id: randomUUID(), lwin11: null, critic_score: null };
    case 'fx_rates':
      return { source: 'BCE via Frankfurter' };
    case 'wine_market_summary':
      return {};
    default:
      return { id: randomUUID() };
  }
}

/** Découpe une liste de colonnes PostgREST au premier niveau (parenthèses respectées). */
function splitColumns(columns: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let current = '';
  for (const char of columns) {
    if (char === '(') depth += 1;
    if (char === ')') depth -= 1;
    if (char === ',' && depth === 0) {
      out.push(current.trim());
      current = '';
    } else current += char;
  }
  if (current.trim()) out.push(current.trim());
  return out;
}

function compare(a: unknown, b: unknown): number {
  if (a === b) return 0;
  if (a === null || a === undefined) return 1;
  if (b === null || b === undefined) return -1;
  return (a as number | string) < (b as number | string) ? -1 : 1;
}

export interface SimulatedSupabaseOptions {
  /** Appelé à chaque requête (avancer une horloge, compter). */
  onRequest?: (request: SimulatedRequest) => void;
  /** Horodatage des valeurs par défaut (`started_at`, `ingested_at`). */
  now?: () => Date;
}

export function simulatedSupabase(options: SimulatedSupabaseOptions = {}) {
  const tables = new Map<string, Row[]>();
  const requests: SimulatedRequest[] = [];
  const now = options.now ?? (() => new Date());
  const table = (name: string): Row[] => {
    if (!tables.has(name)) tables.set(name, []);
    return tables.get(name)!;
  };
  const log = (request: SimulatedRequest) => {
    requests.push(request);
    options.onRequest?.(request);
  };

  const conflict = (name: string, row: Row, keys: string[][]): Row | undefined =>
    table(name).find((existing) =>
      keys.some((columns) => columns.every((column) => row[column] !== null && row[column] !== undefined && existing[column] === row[column])),
    );

  const project = (name: string, row: Row, columns: string): Row => {
    const out: Row = {};
    for (const item of splitColumns(columns)) {
      if (item === '*') {
        Object.assign(out, structuredClone(row));
        continue;
      }
      const [alias, path] = item.includes(':') && !item.includes('(') ? item.split(':') : [null, item];
      const embedded = path.match(/^([a-z_]+)(?:!inner)?\((.*)\)$/);
      if (embedded) {
        const [, relation, inner] = embedded;
        const foreignKey = `${relation.replace(/s$/, '')}_id`;
        const target = table(relation).find((candidate) => candidate.id === row[foreignKey]);
        out[alias ?? relation] = target ? project(relation, target, inner) : null;
        continue;
      }
      const json = path.match(/^([a-z_]+)->>([a-z_]+)$/);
      if (json) {
        const value = (row[json[1]] as Row | null)?.[json[2]];
        out[alias ?? json[2]] = value === undefined || value === null ? null : String(value);
        continue;
      }
      out[alias ?? path] = structuredClone(row[path] ?? null);
    }
    return out;
  };

  class SimulatedQuery {
    private operation: Exclude<Operation, 'rpc'> = 'select';
    private columns: string | null = null;
    private returning = false;
    private count = false;
    private head = false;
    private payload: Row[] = [];
    private patch: Row = {};
    private onConflict: string[] | null = null;
    private ignoreDuplicates = false;
    private readonly filters: ((row: Row) => boolean)[] = [];
    private readonly orders: { column: string; ascending: boolean }[] = [];
    private from: number | null = null;
    private to: number | null = null;
    private max: number | null = null;
    private singleMode: 'single' | 'maybeSingle' | null = null;

    constructor(private readonly name: string) {}

    select(columns = '*', opts: { count?: string; head?: boolean } = {}) {
      this.columns = columns;
      if (this.operation !== 'select') this.returning = true;
      this.count = opts.count === 'exact';
      this.head = opts.head === true;
      return this;
    }
    insert(rows: Row | Row[]) {
      this.operation = 'insert';
      this.payload = Array.isArray(rows) ? rows : [rows];
      return this;
    }
    upsert(rows: Row | Row[], opts: { onConflict?: string; ignoreDuplicates?: boolean } = {}) {
      this.operation = 'upsert';
      this.payload = Array.isArray(rows) ? rows : [rows];
      this.onConflict = opts.onConflict ? opts.onConflict.split(',').map((c) => c.trim()) : null;
      this.ignoreDuplicates = opts.ignoreDuplicates === true;
      return this;
    }
    update(patch: Row) {
      this.operation = 'update';
      this.patch = patch;
      return this;
    }
    delete() {
      this.operation = 'delete';
      return this;
    }
    eq(column: string, value: unknown) {
      this.filters.push((row) => row[column] === value);
      return this;
    }
    neq(column: string, value: unknown) {
      this.filters.push((row) => row[column] !== value);
      return this;
    }
    lt(column: string, value: unknown) {
      this.filters.push((row) => compare(row[column], value) < 0);
      return this;
    }
    lte(column: string, value: unknown) {
      this.filters.push((row) => compare(row[column], value) <= 0);
      return this;
    }
    gt(column: string, value: unknown) {
      this.filters.push((row) => compare(row[column], value) > 0);
      return this;
    }
    gte(column: string, value: unknown) {
      this.filters.push((row) => compare(row[column], value) >= 0);
      return this;
    }
    in(column: string, values: unknown[]) {
      const wanted = new Set(values);
      this.filters.push((row) => wanted.has(row[column]));
      return this;
    }
    order(column: string, opts: { ascending?: boolean } = {}) {
      this.orders.push({ column, ascending: opts.ascending !== false });
      return this;
    }
    range(from: number, to: number) {
      this.from = from;
      this.to = to;
      return this;
    }
    limit(count: number) {
      this.max = count;
      return this;
    }
    single() {
      this.singleMode = 'single';
      return this;
    }
    maybeSingle() {
      this.singleMode = 'maybeSingle';
      return this;
    }
    then<T1, T2 = never>(resolve: (value: { data: unknown; error: unknown; count: number | null }) => T1, reject?: (reason: unknown) => T2) {
      let result: { data: unknown; error: unknown; count: number | null };
      try {
        result = this.execute();
      } catch (error) {
        return Promise.reject(error).then(resolve, reject);
      }
      return Promise.resolve(result).then(resolve, reject);
    }

    private matching(): Row[] {
      return table(this.name).filter((row) => this.filters.every((filter) => filter(row)));
    }

    private output(rows: Row[]): { data: unknown; error: unknown; count: number | null } {
      const projected = this.columns ? rows.map((row) => project(this.name, row, this.columns!)) : null;
      if (this.singleMode) {
        if (!projected?.length) {
          return this.singleMode === 'single' ? { data: null, error: { message: 'aucune ligne', code: 'PGRST116' }, count: null } : { data: null, error: null, count: null };
        }
        return { data: projected[0], error: null, count: null };
      }
      return { data: projected, error: null, count: null };
    }

    private execute(): { data: unknown; error: unknown; count: number | null } {
      const at = now().toISOString();
      const keys = UNIQUE_KEYS[this.name] ?? [['id']];
      if (this.operation === 'select') {
        let rows = this.matching();
        const total = rows.length;
        for (const { column, ascending } of [...this.orders].reverse()) {
          rows = [...rows].sort((a, b) => (ascending ? 1 : -1) * compare(a[column], b[column]));
        }
        if (this.from !== null) rows = rows.slice(this.from, (this.to ?? rows.length - 1) + 1);
        if (this.max !== null) rows = rows.slice(0, this.max);
        log({ table: this.name, operation: 'select', rows: this.head ? 0 : rows.length });
        if (this.head) return { data: null, error: null, count: this.count ? total : null };
        return { ...this.output(rows), count: this.count ? total : null };
      }
      if (this.operation === 'insert' || this.operation === 'upsert') {
        log({ table: this.name, operation: this.operation, rows: this.payload.length });
        const written: Row[] = [];
        const conflictKeys = this.operation === 'upsert' ? [this.onConflict ?? ['id']] : keys;
        for (const incoming of this.payload) {
          const existing = conflict(this.name, incoming, conflictKeys);
          if (existing && this.operation === 'insert') {
            return { data: null, error: { message: `duplicate key value violates unique constraint (${this.name})`, code: '23505' }, count: null };
          }
          if (existing) {
            if (this.ignoreDuplicates) continue;
            Object.assign(existing, structuredClone(incoming));
            written.push(existing);
            continue;
          }
          const row = { ...defaults(this.name, at), ...structuredClone(incoming) };
          if (conflict(this.name, row, keys)) {
            return { data: null, error: { message: `duplicate key value violates unique constraint (${this.name})`, code: '23505' }, count: null };
          }
          table(this.name).push(row);
          written.push(row);
        }
        return this.returning ? this.output(written) : { data: null, error: null, count: null };
      }
      if (this.operation === 'update') {
        const rows = this.matching();
        log({ table: this.name, operation: 'update', rows: rows.length });
        for (const row of rows) Object.assign(row, structuredClone(this.patch));
        return this.returning ? this.output(rows) : { data: null, error: null, count: null };
      }
      const doomed = new Set(this.matching());
      log({ table: this.name, operation: 'delete', rows: doomed.size });
      tables.set(this.name, table(this.name).filter((row) => !doomed.has(row)));
      return { data: null, error: null, count: null };
    }
  }

  const rpc = async (name: string, args: Row = {}) => {
    log({ table: name, operation: 'rpc', rows: 0 });
    if (name === 'search_wines') {
      const wanted = normalizeWineName(String(args.query ?? ''));
      const producers = new Map(table('producers').map((p) => [p.id, String(p.name)]));
      const hits = table('wines')
        .map((wine) => ({ wine, similarity: trigramSimilarity(normalizeWineName(String(wine.name)), wanted) }))
        .filter(({ wine, similarity }) => similarity >= 0.3 || normalizeWineName(String(wine.name)).includes(wanted))
        .sort((a, b) => b.similarity - a.similarity)
        .slice(0, Number(args.max_results ?? 20));
      return { data: hits.map(({ wine, similarity }) => ({ wine_id: wine.id, wine_name: wine.name, producer_name: producers.get(wine.producer_id) ?? '', similarity })), error: null };
    }
    if (name === 'refresh_market_indices') return { data: 0, error: null };
    return { data: null, error: { message: `fonction inconnue : ${name}` } };
  };

  const client = { from: (name: string) => new SimulatedQuery(name), rpc };
  return {
    client: client as unknown as SupabaseClient,
    tables,
    table,
    requests,
    /** Requêtes par table et opération (« market_observations upsert » → 3). */
    breakdown(): Record<string, number> {
      const out: Record<string, number> = {};
      for (const request of requests) out[`${request.table} ${request.operation}`] = (out[`${request.table} ${request.operation}`] ?? 0) + 1;
      return out;
    },
    /** Requêtes d'écriture (insert, upsert, update, delete) hors journal des synchronisations. */
    dataWrites(): SimulatedRequest[] {
      return requests.filter((r) => ['insert', 'upsert', 'update', 'delete'].includes(r.operation) && !['sync_runs', 'market_sources'].includes(r.table));
    },
  };
}

/**
 * Base simulée pré-remplie comme la production : sources du registre
 * (activées, jamais synchronisées) et référentiel de départ (producteurs,
 * appellations, cuvées ; aucun millésime ni prix).
 */
export function seedMarketReferentiel(db: ReturnType<typeof simulatedSupabase>): void {
  const memory = MemoryMarketStore.withReferentiel();
  db.table('market_sources').push(
    ...SOURCE_REGISTRY.map((source) => ({
      id: source.id,
      name: source.name,
      kind: source.kind,
      access: source.access,
      homepage: source.homepage,
      required_env: [...source.requiredEnv],
      produces: [...source.produces],
      license_note: source.licenseNote,
      enabled: true,
      sync_interval_minutes: source.syncIntervalMinutes,
      last_sync_at: null,
      last_status: null,
      last_error: null,
      observations_count: 0,
    })),
  );
  db.table('producers').push(...memory.producers.map((p) => ({ id: p.id, name: p.name, slug: p.slug, wikidata_id: p.wikidataId })));
  db.table('appellations').push(...memory.appellations.map((a) => ({ id: a.id, name: a.name, slug: a.slug, region: a.region ?? null })));
  db.table('wines').push(
    ...memory.wines.map((w) => ({
      id: w.wineId,
      name: w.name,
      slug: w.slug,
      lwin7: w.lwin7,
      classification: w.classification,
      metadata: w.metadata ?? {},
      producer_id: w.producerId,
      is_tracked: w.isTracked !== false,
    })),
  );
}
