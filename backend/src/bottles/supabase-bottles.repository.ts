import {
  accentInsensitivePattern,
  anyColumnMatches,
  DbProvider,
  defaultDb,
  fetchAll,
  fetchPage,
  isUuid,
  Page,
  pageBounds,
  toIso,
  toNumber,
  toPage,
  unwrap,
} from '../database/postgrest';
import { Bottle, BottleCondition, BottleCustody, BottleFormatCode, Region, ScanOutcome, WineColor } from '../shared/types';
import type { BottleListQuery, BottlePatch, BottlesRepository, PlatformCellarSummary } from './bottles.repository';
import type { BottleSortField } from './dto/list-bottles-query.dto';

/** Ligne de `public.cellar_bottles`. */
export interface CellarBottleRow {
  id: string;
  owner_id: string;
  wine_vintage_id?: string | null;
  nom: string;
  appellation: string;
  region: Region;
  millesime: string;
  quantite: number;
  valeur_unitaire: number | string;
  confiance: number;
  liquidite: number;
  tendance_12m: number | string;
  color: WineColor | null;
  barcode?: string | null;
  condition: BottleCondition | null;
  custody: BottleCustody | null;
  /** Format et emplacement (#256, migration 20261124000200). */
  format?: BottleFormatCode | null;
  emplacement?: string | null;
  /** Trace du scan (#209, migration 20261123000300). */
  scan_decision?: ScanOutcome | null;
  scan_decision_reason?: string | null;
  scan_wine_id?: string | null;
  scan_engine?: string | null;
  scan_corrected?: boolean | null;
  added_at: string;
  updated_at?: string;
}

export function bottleFromRow(row: CellarBottleRow): Bottle {
  return {
    id: row.id,
    ownerId: row.owner_id,
    nom: row.nom,
    appellation: row.appellation,
    region: row.region,
    millesime: row.millesime,
    quantite: row.quantite,
    valeurUnitaire: toNumber(row.valeur_unitaire),
    confiance: row.confiance,
    liquidite: row.liquidite,
    tendance12m: toNumber(row.tendance_12m),
    addedAt: toIso(row.added_at),
    ...(row.color ? { color: row.color } : {}),
    ...(row.barcode ? { barcode: row.barcode } : {}),
    ...(row.condition ? { condition: row.condition } : {}),
    ...(row.custody ? { custody: row.custody } : {}),
    ...(row.format ? { format: row.format } : {}),
    ...(row.emplacement ? { emplacement: row.emplacement } : {}),
    ...(row.scan_decision ? { scanDecision: row.scan_decision } : {}),
    ...(row.scan_decision_reason ? { scanDecisionReason: row.scan_decision_reason } : {}),
    ...(row.scan_wine_id ? { scanWineId: row.scan_wine_id } : {}),
    ...(row.scan_engine ? { scanEngine: row.scan_engine } : {}),
    ...(typeof row.scan_corrected === 'boolean' ? { scanCorrected: row.scan_corrected } : {}),
  };
}

const COLUMNS: Record<keyof BottlePatch, keyof CellarBottleRow> = {
  nom: 'nom',
  appellation: 'appellation',
  region: 'region',
  millesime: 'millesime',
  quantite: 'quantite',
  valeurUnitaire: 'valeur_unitaire',
  confiance: 'confiance',
  liquidite: 'liquidite',
  tendance12m: 'tendance_12m',
  color: 'color',
  barcode: 'barcode',
  condition: 'condition',
  custody: 'custody',
  format: 'format',
  emplacement: 'emplacement',
  scanDecision: 'scan_decision',
  scanDecisionReason: 'scan_decision_reason',
  scanWineId: 'scan_wine_id',
  scanEngine: 'scan_engine',
  scanCorrected: 'scan_corrected',
};

/** Champs fournis seulement ; `null` efface la colonne. */
export function bottlePatchToRow(patch: BottlePatch): Partial<CellarBottleRow> {
  const row: Record<string, unknown> = {};
  for (const [key, column] of Object.entries(COLUMNS) as [keyof BottlePatch, keyof CellarBottleRow][]) {
    const value = patch[key];
    if (value !== undefined) row[column] = value;
  }
  return row as Partial<CellarBottleRow>;
}

export function bottleToRow(bottle: Bottle): CellarBottleRow {
  return {
    id: bottle.id,
    owner_id: bottle.ownerId,
    nom: bottle.nom,
    appellation: bottle.appellation,
    region: bottle.region,
    millesime: bottle.millesime,
    quantite: bottle.quantite,
    valeur_unitaire: bottle.valeurUnitaire,
    confiance: bottle.confiance,
    liquidite: bottle.liquidite,
    tendance_12m: bottle.tendance12m,
    color: bottle.color ?? null,
    barcode: bottle.barcode ?? null,
    condition: bottle.condition ?? null,
    custody: bottle.custody ?? null,
    // Format et emplacement écrits seulement quand ils sont renseignés (base sans la migration 20261124000200).
    ...(bottle.format ? { format: bottle.format } : {}),
    ...(bottle.emplacement ? { emplacement: bottle.emplacement } : {}),
    // Colonnes du scan écrites seulement quand elles sont renseignées : une
    // base sans la migration 20261123000300 accepte toujours les saisies manuelles.
    ...(bottle.scanDecision ? { scan_decision: bottle.scanDecision } : {}),
    ...(bottle.scanDecisionReason ? { scan_decision_reason: bottle.scanDecisionReason } : {}),
    ...(bottle.scanWineId ? { scan_wine_id: bottle.scanWineId } : {}),
    ...(bottle.scanEngine ? { scan_engine: bottle.scanEngine } : {}),
    ...(typeof bottle.scanCorrected === 'boolean' ? { scan_corrected: bottle.scanCorrected } : {}),
    added_at: bottle.addedAt,
  };
}

const SORT_COLUMNS: Record<BottleSortField, string> = {
  addedAt: 'added_at',
  valeurUnitaire: 'valeur_unitaire',
  nom: 'nom',
  millesime: 'millesime',
  quantite: 'quantite',
};

const TABLE = 'cellar_bottles';

/**
 * Caves dans `public.cellar_bottles`. La clé secrète contourne la RLS :
 * chaque requête filtre explicitement sur `owner_id`.
 */
export class SupabaseBottlesRepository implements BottlesRepository {
  constructor(private readonly db: DbProvider = defaultDb) {}

  async insert(bottle: Bottle): Promise<Bottle> {
    const result = await this.db().from(TABLE).insert(bottleToRow(bottle)).select('*').single();
    return bottleFromRow(unwrap(result, 'création bouteille') as CellarBottleRow);
  }

  async findAll(ownerId: string): Promise<Bottle[]> {
    const rows = await fetchAll<CellarBottleRow>(
      (from, to) =>
        this.db().from(TABLE).select('*').eq('owner_id', ownerId)
          .order('added_at', { ascending: false }).order('id', { ascending: true }).range(from, to),
      'cave',
    );
    return rows.map(bottleFromRow);
  }

  async list(query: BottleListQuery, ownerId: string): Promise<Page<Bottle>> {
    const { page, pageSize, search, region, color, millesime, priceMin, priceMax, sortBy, sortOrder } = query;
    const pattern = search ? accentInsensitivePattern(search) : undefined;
    if (pattern === null) return toPage([], 0, page, pageSize);

    const filtered = (head: boolean) => {
      let q = this.db().from(TABLE).select('*', { count: 'exact', head }).eq('owner_id', ownerId);
      if (pattern) q = q.or(anyColumnMatches(['nom', 'appellation'], pattern));
      if (region) q = q.eq('region', region);
      if (color) q = q.eq('color', color);
      if (millesime) q = q.eq('millesime', millesime);
      if (priceMin !== undefined) q = q.gte('valeur_unitaire', priceMin);
      if (priceMax !== undefined) q = q.lte('valeur_unitaire', priceMax);
      return q;
    };
    const { from, to } = pageBounds(page, pageSize);
    const { rows, total } = await fetchPage<CellarBottleRow>(
      () => filtered(false)
        .order(SORT_COLUMNS[sortBy], { ascending: sortOrder === 'asc' })
        .order('id', { ascending: true })
        .range(from, to),
      () => filtered(true),
      'liste cave',
    );
    return toPage(rows.map(bottleFromRow), total, page, pageSize);
  }

  async findById(id: string, ownerId: string): Promise<Bottle | null> {
    if (!isUuid(id)) return null;
    const result = await this.db().from(TABLE).select('*').eq('id', id).eq('owner_id', ownerId).maybeSingle();
    const row = unwrap(result, 'lecture bouteille') as CellarBottleRow | null;
    return row ? bottleFromRow(row) : null;
  }

  async update(id: string, patch: BottlePatch, ownerId: string): Promise<Bottle | null> {
    if (!isUuid(id)) return null;
    const changes = bottlePatchToRow(patch);
    if (Object.keys(changes).length === 0) return this.findById(id, ownerId);
    const result = await this.db().from(TABLE).update(changes).eq('id', id).eq('owner_id', ownerId).select('*').maybeSingle();
    const row = unwrap(result, 'mise à jour bouteille') as CellarBottleRow | null;
    return row ? bottleFromRow(row) : null;
  }

  async delete(id: string, ownerId: string): Promise<boolean> {
    if (!isUuid(id)) return false;
    const result = await this.db().from(TABLE).delete().eq('id', id).eq('owner_id', ownerId).select('id');
    return (unwrap(result, 'suppression bouteille') ?? []).length > 0;
  }

  async platformSummary(lowQuantityThreshold: number, limit: number): Promise<PlatformCellarSummary> {
    const totals = await fetchAll<Pick<CellarBottleRow, 'quantite' | 'valeur_unitaire'>>(
      (from, to) => this.db().from(TABLE).select('quantite, valeur_unitaire').order('id', { ascending: true }).range(from, to),
      'agrégats caves',
    );
    // Le total vient du décompte exact ; seules les lignes affichées sont limitées.
    const low = await this.db().from(TABLE).select('*', { count: 'exact' }).lte('quantite', lowQuantityThreshold)
      .order('quantite', { ascending: true }).order('id', { ascending: true }).limit(limit);
    return {
      totalValue: totals.reduce((sum, row) => sum + toNumber(row.valeur_unitaire) * row.quantite, 0),
      totalBottles: totals.reduce((sum, row) => sum + row.quantite, 0),
      lowQuantity: ((unwrap(low, 'stock critique') ?? []) as CellarBottleRow[]).map(bottleFromRow),
      lowQuantityCount: low.count ?? 0,
    };
  }
}
