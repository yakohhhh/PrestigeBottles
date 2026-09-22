import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { v4 as uuidv4 } from 'uuid';
import { AuthenticatedUser } from '../auth/constants';
import { BottlesService } from '../bottles/bottles.service';
import { InsightsService } from '../insights/insights.service';
import { ExpertReview, ReportLine, ValuationReport } from './report.types';

/** Seuil par défaut (EUR) au-delà duquel une revue expert est exigée (#78). */
export const DEFAULT_EXPERT_THRESHOLD = 10_000;

@Injectable()
export class ReportsService {
  private readonly reports = new Map<string, ValuationReport>();

  private readonly threshold = Number(process.env.REPORT_EXPERT_THRESHOLD ?? DEFAULT_EXPERT_THRESHOLD);

  constructor(
    private readonly bottlesService: BottlesService,
    private readonly insightsService: InsightsService,
  ) {}

  /**
   * Crée un rapport de valorisation à partir de l'état courant de la cave.
   * Au-delà du seuil, le rapport passe en attente de contre-signature expert
   * au lieu d'être publié en statut automatique.
   */
  async createReport(requestedBy: AuthenticatedUser): Promise<ValuationReport> {
    const bottles = await this.bottlesService.getAllBottles(requestedBy.id);
    const lines: ReportLine[] = [];

    for (const bottle of bottles) {
      const insight = await this.insightsService.getBottleInsight(bottle.id, requestedBy.id);
      lines.push({
        bottleId: bottle.id,
        nom: bottle.nom,
        millesime: bottle.millesime,
        region: bottle.region,
        quantite: bottle.quantite,
        valeurUnitaireMarche: insight.valuation.estimatedMid,
        basis: insight.valuation.basis,
        confidenceLevel: insight.confidence.level,
        authenticityVerdict: insight.authenticity.verdict,
      });
    }

    const totalMarketValue = lines.reduce(
      (sum, line) => sum + (line.valeurUnitaireMarche ?? 0) * line.quantite,
      0,
    );

    const report: ValuationReport = {
      id: uuidv4(),
      createdAt: new Date().toISOString(),
      requestedById: requestedBy.id,
      requestedByEmail: requestedBy.email,
      lines,
      totalMarketValue,
      expertThreshold: this.threshold,
      status: totalMarketValue > this.threshold ? 'en-attente-expert' : 'auto',
    };

    this.reports.set(report.id, report);
    return report;
  }

  /** Un utilisateur voit ses rapports ; un expert (admin) les voit tous. */
  listReports(user: AuthenticatedUser): ValuationReport[] {
    return [...this.reports.values()]
      .filter((report) => user.role === 'admin' || report.requestedById === user.id)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  getReport(id: string, user?: AuthenticatedUser): ValuationReport {
    const report = this.reports.get(id);
    // Un rapport d'un autre utilisateur est indistinguable d'un rapport inexistant.
    if (!report || (user && user.role !== 'admin' && report.requestedById !== user.id)) {
      throw new NotFoundException(`Report ${id} not found`);
    }
    return report;
  }

  /** Contre-signature par un expert accrédité : certification ou rejet (#78). */
  review(
    id: string,
    expert: AuthenticatedUser,
    decision: 'certifie' | 'rejete',
    accreditation: string,
    comment?: string,
  ): ValuationReport {
    const report = this.getReport(id);
    if (report.status !== 'en-attente-expert') {
      throw new ConflictException(
        `Le rapport est en statut "${report.status}" : seul un rapport en attente d'expert peut être contre-signé`,
      );
    }

    const signedAt = new Date().toISOString();
    const review: ExpertReview = {
      expertId: expert.id,
      expertName: expert.name,
      expertEmail: expert.email,
      accreditation,
      decision,
      comment,
      signedAt,
      signatureHash: this.computeSignatureHash(report, expert, decision, signedAt),
    };

    report.review = review;
    report.status = decision === 'certifie' ? 'certifie-expert' : 'rejete-expert';
    return report;
  }

  /** Recalcule l'empreinte pour vérifier qu'un rapport certifié n'a pas été altéré. */
  verifySignature(report: ValuationReport): boolean {
    if (!report.review) return false;
    const expected = this.computeSignatureHash(
      report,
      {
        id: report.review.expertId,
        email: report.review.expertEmail,
        name: report.review.expertName,
        role: 'admin',
      },
      report.review.decision,
      report.review.signedAt,
    );
    return expected === report.review.signatureHash;
  }

  private computeSignatureHash(
    report: ValuationReport,
    expert: AuthenticatedUser,
    decision: string,
    signedAt: string,
  ): string {
    const payload = JSON.stringify({
      reportId: report.id,
      lines: report.lines,
      totalMarketValue: report.totalMarketValue,
      expertId: expert.id,
      expertEmail: expert.email,
      decision,
      signedAt,
    });
    return createHash('sha256').update(payload).digest('hex');
  }
}
