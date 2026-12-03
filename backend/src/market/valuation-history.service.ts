import { Inject, Injectable, Optional } from '@nestjs/common';
import { createHash } from 'node:crypto';
import {
  DbProvider,
  defaultDb,
  fetchAll,
  isUuid,
  toIso,
  toNumber,
  unwrap,
} from '../database/postgrest';
import { userDataPersisted } from '../database/supabase-admin';
import { MarketValuation, ValuationQuery, hasMarketEstimate } from './market-valuation.service';

/** Version archivée d'une valorisation (#72) : auditable et rejouable. */
export interface ValuationVersion {
  version: number;
  bottleId: string;
  /** Première émission de cette version. */
  recordedAt: string;
  /** Dernière fois que cette version a été recalculée à l'identique. */
  lastConfirmedAt: string;
  /** Empreinte SHA-256 des entrées (vin, millésime, appellation, état). */
  inputsHash: string;
  evidenceHash: string;
  basis: MarketValuation['basis'];
  estimatedLow: number;
  estimatedMid: number;
  estimatedHigh: number;
  conditionMultiplier: number;
  sources: string[];
  /** Références des comparables utilisés (auditables auprès des sources). */
  comparableRefs: string[];
  /** Hérité des anciennes versions ; plus alimenté (aucun repli heuristique). */
  fallbackReason?: string;
}

function hashInputs(query: ValuationQuery): string {
  const payload = JSON.stringify({
    nom: query.nom.trim().toLowerCase(),
    millesime: query.millesime,
    appellation: query.appellation ?? null,
    detectedQuality: query.detectedQuality ?? null,
    condition: query.condition ?? null,
  });
  return createHash('sha256').update(payload).digest('hex');
}

/** Montants archivés au centime (colonnes `numeric(12,2)`). */
function cents(value: number): number {
  return Math.round(value * 100) / 100;
}

export const VALUATION_HISTORY_REPOSITORY = Symbol('VALUATION_HISTORY_REPOSITORY');

/** Historique par bouteille ; le propriétaire est toujours fourni et filtré. */
export interface ValuationHistoryRepository {
  latest(bottleId: string, ownerId: string): Promise<ValuationVersion | null>;
  list(bottleId: string, ownerId: string): Promise<ValuationVersion[]>;
  /** `null` si cette version existe déjà (enregistrement concurrent). */
  insert(version: ValuationVersion, ownerId: string): Promise<ValuationVersion | null>;
  confirm(bottleId: string, ownerId: string, version: number, at: string): Promise<void>;
  /** Toutes les versions d'un compte, bouteilles confondues. */
  listByOwner(ownerId: string): Promise<ValuationVersion[]>;
  /** Mémoire seulement : en base, supprimer le compte efface l'historique en cascade (#262). */
  forgetOwner?(ownerId: string): void;
}

export function createValuationHistoryRepository(): ValuationHistoryRepository {
  return userDataPersisted() ? new SupabaseValuationHistoryRepository() : new InMemoryValuationHistoryRepository();
}

export class InMemoryValuationHistoryRepository implements ValuationHistoryRepository {
  private readonly history = new Map<string, { ownerId: string; versions: ValuationVersion[] }>();

  async latest(bottleId: string, ownerId: string): Promise<ValuationVersion | null> {
    const versions = await this.list(bottleId, ownerId);
    return versions[versions.length - 1] ?? null;
  }

  async list(bottleId: string, ownerId: string): Promise<ValuationVersion[]> {
    const entry = this.history.get(bottleId);
    return entry && entry.ownerId === ownerId ? entry.versions.map((version) => ({ ...version })) : [];
  }

  async insert(version: ValuationVersion, ownerId: string): Promise<ValuationVersion | null> {
    const entry = this.history.get(version.bottleId) ?? { ownerId, versions: [] };
    if (entry.ownerId !== ownerId || entry.versions.some((existing) => existing.version === version.version)) return null;
    entry.versions.push({ ...version });
    this.history.set(version.bottleId, entry);
    return { ...version };
  }

  async confirm(bottleId: string, ownerId: string, version: number, at: string): Promise<void> {
    const entry = this.history.get(bottleId);
    const target = entry?.ownerId === ownerId ? entry.versions.find((candidate) => candidate.version === version) : undefined;
    if (target) target.lastConfirmedAt = at;
  }

  async listByOwner(ownerId: string): Promise<ValuationVersion[]> {
    return [...this.history.values()].filter((entry) => entry.ownerId === ownerId)
      .flatMap((entry) => entry.versions.map((version) => ({ ...version })));
  }

  forgetOwner(ownerId: string): void {
    for (const [bottleId, entry] of this.history) if (entry.ownerId === ownerId) this.history.delete(bottleId);
  }
}

/** Ligne de `public.bottle_valuation_versions`. */
export interface ValuationVersionRow {
  id?: string;
  bottle_id: string;
  owner_id: string;
  version: number;
  recorded_at: string;
  last_confirmed_at: string;
  inputs_hash: string;
  evidence_hash: string;
  basis: string;
  estimated_low: number | string;
  estimated_mid: number | string;
  estimated_high: number | string;
  condition_multiplier: number | string;
  sources: string[] | null;
  comparable_refs: string[] | null;
  fallback_reason: string | null;
}

export function valuationVersionFromRow(row: ValuationVersionRow): ValuationVersion {
  return {
    version: row.version,
    bottleId: row.bottle_id,
    recordedAt: toIso(row.recorded_at),
    lastConfirmedAt: toIso(row.last_confirmed_at),
    inputsHash: row.inputs_hash,
    evidenceHash: row.evidence_hash,
    basis: row.basis as ValuationVersion['basis'],
    estimatedLow: toNumber(row.estimated_low),
    estimatedMid: toNumber(row.estimated_mid),
    estimatedHigh: toNumber(row.estimated_high),
    conditionMultiplier: toNumber(row.condition_multiplier),
    sources: [...(row.sources ?? [])],
    comparableRefs: [...(row.comparable_refs ?? [])],
    ...(row.fallback_reason ? { fallbackReason: row.fallback_reason } : {}),
  };
}

export function valuationVersionToRow(version: ValuationVersion, ownerId: string): ValuationVersionRow {
  return {
    bottle_id: version.bottleId,
    owner_id: ownerId,
    version: version.version,
    recorded_at: version.recordedAt,
    last_confirmed_at: version.lastConfirmedAt,
    inputs_hash: version.inputsHash,
    evidence_hash: version.evidenceHash,
    basis: version.basis,
    estimated_low: version.estimatedLow,
    estimated_mid: version.estimatedMid,
    estimated_high: version.estimatedHigh,
    condition_multiplier: version.conditionMultiplier,
    sources: version.sources,
    comparable_refs: version.comparableRefs,
    fallback_reason: version.fallbackReason ?? null,
  };
}

const TABLE = 'bottle_valuation_versions';

/** Historique dans `public.bottle_valuation_versions` (unicité bouteille + version). */
export class SupabaseValuationHistoryRepository implements ValuationHistoryRepository {
  constructor(private readonly db: DbProvider = defaultDb) {}

  async latest(bottleId: string, ownerId: string): Promise<ValuationVersion | null> {
    if (!isUuid(bottleId)) return null;
    const result = await this.db().from(TABLE).select('*').eq('bottle_id', bottleId).eq('owner_id', ownerId)
      .order('version', { ascending: false }).limit(1).maybeSingle();
    const row = unwrap(result, 'dernière valorisation') as ValuationVersionRow | null;
    return row ? valuationVersionFromRow(row) : null;
  }

  async list(bottleId: string, ownerId: string): Promise<ValuationVersion[]> {
    if (!isUuid(bottleId)) return [];
    const rows = await fetchAll<ValuationVersionRow>(
      (from, to) => this.db().from(TABLE).select('*').eq('bottle_id', bottleId).eq('owner_id', ownerId)
        .order('version', { ascending: true }).range(from, to),
      'historique valorisations',
    );
    return rows.map(valuationVersionFromRow);
  }

  async insert(version: ValuationVersion, ownerId: string): Promise<ValuationVersion | null> {
    const result = await this.db().from(TABLE).insert(valuationVersionToRow(version, ownerId)).select('*').single();
    if (result.error?.code === '23505') return null;
    return valuationVersionFromRow(unwrap(result, 'archivage valorisation') as ValuationVersionRow);
  }

  async confirm(bottleId: string, ownerId: string, version: number, at: string): Promise<void> {
    const result = await this.db().from(TABLE).update({ last_confirmed_at: at })
      .eq('bottle_id', bottleId).eq('owner_id', ownerId).eq('version', version);
    unwrap(result, 'confirmation valorisation');
  }

  async listByOwner(ownerId: string): Promise<ValuationVersion[]> {
    const rows = await fetchAll<ValuationVersionRow>(
      (from, to) => this.db().from(TABLE).select('*').eq('owner_id', ownerId)
        .order('bottle_id', { ascending: true }).order('version', { ascending: true }).range(from, to),
      'export valorisations',
    );
    return rows.map(valuationVersionFromRow);
  }
}

/**
 * Historique versionné des valorisations (#72). Une nouvelle version n'est
 * créée que si les entrées OU le résultat changent (nouvelles ingestions de
 * comparables, état modifié...) ; un recalcul identique confirme la version
 * courante au lieu de dupliquer. Seules les cotes adossées à des ventes
 * comparables sont archivées : « données insuffisantes » n'a pas de chiffre à
 * versionner. Persisté dans Supabase quand les comptes et la base sont
 * configurés, sinon en mémoire.
 */
@Injectable()
export class ValuationHistoryService {
  private readonly repository: ValuationHistoryRepository;

  constructor(@Optional() @Inject(VALUATION_HISTORY_REPOSITORY) repository?: ValuationHistoryRepository) {
    this.repository = repository ?? createValuationHistoryRepository();
  }

  async record(
    bottleId: string,
    ownerId: string,
    query: ValuationQuery,
    valuation: MarketValuation,
  ): Promise<ValuationVersion | null> {
    if (
      valuation.basis !== 'ventes-comparables' ||
      !hasMarketEstimate(valuation) ||
      valuation.estimatedLow === null ||
      valuation.estimatedHigh === null
    ) {
      return null;
    }
    const inputsHash = hashInputs(query);
    const evidenceHash = createHash('sha256').update(JSON.stringify({
      comparables: [...valuation.comparablesUsed].sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))),
      sources: [...valuation.sources].sort(), condition: valuation.conditionImpact,
      // `fallbackReason: null` conservé pour garder les empreintes déjà archivées stables.
      stats: valuation.stats, fallbackReason: null,
    })).digest('hex');
    const estimatedLow = cents(valuation.estimatedLow);
    const estimatedMid = cents(valuation.estimatedMid);
    const estimatedHigh = cents(valuation.estimatedHigh);

    // Deux tentatives : une écriture concurrente de la même version est relue puis comparée.
    for (let attempt = 0; ; attempt++) {
      const latest = await this.repository.latest(bottleId, ownerId);
      const now = new Date().toISOString();

      const sameAsLatest =
        latest &&
        latest.inputsHash === inputsHash &&
        latest.evidenceHash === evidenceHash &&
        cents(latest.estimatedMid) === estimatedMid &&
        cents(latest.estimatedLow) === estimatedLow &&
        cents(latest.estimatedHigh) === estimatedHigh &&
        latest.basis === valuation.basis;

      if (latest && sameAsLatest) {
        await this.repository.confirm(bottleId, ownerId, latest.version, now);
        return { ...latest, lastConfirmedAt: now };
      }

      const version: ValuationVersion = {
        version: (latest?.version ?? 0) + 1,
        bottleId,
        recordedAt: now,
        lastConfirmedAt: now,
        inputsHash,
        evidenceHash,
        basis: valuation.basis,
        estimatedLow,
        estimatedMid,
        estimatedHigh,
        conditionMultiplier: valuation.conditionImpact.multiplier,
        sources: [...valuation.sources],
        comparableRefs: valuation.comparablesUsed
          .map((c) => c.reference ?? `${c.source}@${c.saleDate}`)
          .sort(),
      };

      const saved = await this.repository.insert(version, ownerId);
      if (saved) return saved;
      if (attempt >= 1) throw new Error('Archivage de la valorisation impossible : versions concurrentes');
    }
  }

  /**
   * Versions adossées à des ventes comparables. Les anciennes versions
   * « repli-heuristique » (barème, avant la suppression du repli) sont
   * écartées : elles ne reflètent aucune donnée de marché.
   */
  async getHistory(bottleId: string, ownerId: string): Promise<ValuationVersion[]> {
    const versions = await this.repository.list(bottleId, ownerId);
    return versions.filter((version) => version.basis === 'ventes-comparables');
  }

  /** Tout l'historique du compte, anciennes versions comprises, pour l'export (#262). */
  exportData(ownerId: string): Promise<ValuationVersion[]> {
    return this.repository.listByOwner(ownerId);
  }

  /** Efface de la mémoire les données d'un compte supprimé (#262). */
  forgetOwner(ownerId: string): void {
    this.repository.forgetOwner?.(ownerId);
  }
}
