import { DbProvider, defaultDb, fetchAll, isUuid, toIso, toNumber, unwrap } from '../database/postgrest';
import { userDataPersisted } from '../database/supabase-admin';
import { ExpertReview, ReportLine, ReportStatus, ValuationReport } from './report.types';

export const REPORTS_REPOSITORY = Symbol('REPORTS_REPOSITORY');

/**
 * Rapports de valorisation. Les lectures croisées (revue par un expert) sont
 * décidées par le service ; le dépôt filtre par propriétaire quand il le reçoit.
 */
export interface ReportsRepository {
  insert(report: ValuationReport): Promise<ValuationReport>;
  /** Du plus récent au plus ancien ; `ownerId` absent = tous les rapports (expert). */
  list(ownerId?: string): Promise<ValuationReport[]>;
  findById(id: string): Promise<ValuationReport | null>;
  /**
   * Enregistre la contre-signature si le rapport est encore dans `expectedStatus`
   * (deux experts simultanés : un seul l'emporte). `null` sinon.
   */
  saveReview(id: string, expectedStatus: ReportStatus, status: ReportStatus, review: ExpertReview): Promise<ValuationReport | null>;
  /** Mémoire seulement : en base, supprimer le compte efface les rapports en cascade (#262). */
  forgetOwner?(ownerId: string): void;
}

export function createReportsRepository(): ReportsRepository {
  return userDataPersisted() ? new SupabaseReportsRepository() : new InMemoryReportsRepository();
}

function byCreatedAtDesc(a: ValuationReport, b: ValuationReport): number {
  return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
}

/**
 * Rapports en mémoire. Les objets sont partagés (pas de copie) : la
 * vérification de sceau des tests porte sur l'instance stockée.
 */
export class InMemoryReportsRepository implements ReportsRepository {
  private readonly reports = new Map<string, ValuationReport>();

  async insert(report: ValuationReport): Promise<ValuationReport> {
    this.reports.set(report.id, report);
    return report;
  }

  async list(ownerId?: string): Promise<ValuationReport[]> {
    return [...this.reports.values()]
      .filter((report) => ownerId === undefined || report.requestedById === ownerId)
      .sort(byCreatedAtDesc);
  }

  async findById(id: string): Promise<ValuationReport | null> {
    return this.reports.get(id) ?? null;
  }

  async saveReview(id: string, expectedStatus: ReportStatus, status: ReportStatus, review: ExpertReview): Promise<ValuationReport | null> {
    const report = this.reports.get(id);
    if (!report || report.status !== expectedStatus) return null;
    report.status = status;
    report.review = review;
    return report;
  }

  forgetOwner(ownerId: string): void {
    for (const report of this.reports.values()) if (report.requestedById === ownerId) this.reports.delete(report.id);
  }
}

/** Ligne de `public.valuation_reports`. */
export interface ValuationReportRow {
  id: string;
  owner_id: string;
  requested_by_email: string;
  lines: ReportLine[] | null;
  total_market_value: number | string;
  expert_threshold: number | string;
  status: ReportStatus;
  review: ExpertReview | null;
  created_at: string;
}

/**
 * Le sceau HMAC porte sur ces valeurs : la conversion doit être
 * déterministe d'une lecture à l'autre (date ISO normalisée, nombres).
 */
export function reportFromRow(row: ValuationReportRow): ValuationReport {
  return {
    id: row.id,
    createdAt: toIso(row.created_at),
    requestedById: row.owner_id,
    requestedByEmail: row.requested_by_email,
    lines: Array.isArray(row.lines) ? row.lines : [],
    totalMarketValue: toNumber(row.total_market_value),
    expertThreshold: toNumber(row.expert_threshold),
    status: row.status,
    ...(row.review ? { review: row.review } : {}),
  };
}

export function reportToRow(report: ValuationReport): ValuationReportRow {
  return {
    id: report.id,
    owner_id: report.requestedById,
    requested_by_email: report.requestedByEmail,
    lines: report.lines,
    total_market_value: report.totalMarketValue,
    expert_threshold: report.expertThreshold,
    status: report.status,
    review: report.review ?? null,
    created_at: report.createdAt,
  };
}

const TABLE = 'valuation_reports';

/** Rapports dans `public.valuation_reports`. */
export class SupabaseReportsRepository implements ReportsRepository {
  constructor(private readonly db: DbProvider = defaultDb) {}

  async insert(report: ValuationReport): Promise<ValuationReport> {
    const result = await this.db().from(TABLE).insert(reportToRow(report)).select('*').single();
    return reportFromRow(unwrap(result, 'création rapport') as ValuationReportRow);
  }

  async list(ownerId?: string): Promise<ValuationReport[]> {
    const rows = await fetchAll<ValuationReportRow>((from, to) => {
      let q = this.db().from(TABLE).select('*');
      if (ownerId !== undefined) q = q.eq('owner_id', ownerId);
      return q.order('created_at', { ascending: false }).order('id', { ascending: true }).range(from, to);
    }, 'liste rapports');
    return rows.map(reportFromRow);
  }

  async findById(id: string): Promise<ValuationReport | null> {
    if (!isUuid(id)) return null;
    const result = await this.db().from(TABLE).select('*').eq('id', id).maybeSingle();
    const row = unwrap(result, 'lecture rapport') as ValuationReportRow | null;
    return row ? reportFromRow(row) : null;
  }

  async saveReview(id: string, expectedStatus: ReportStatus, status: ReportStatus, review: ExpertReview): Promise<ValuationReport | null> {
    if (!isUuid(id)) return null;
    const result = await this.db()
      .from(TABLE)
      .update({ status, review })
      .eq('id', id)
      .eq('status', expectedStatus)
      .select('*')
      .maybeSingle();
    const row = unwrap(result, 'contre-signature rapport') as ValuationReportRow | null;
    return row ? reportFromRow(row) : null;
  }
}
