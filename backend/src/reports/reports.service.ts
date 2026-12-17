import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { createHmac } from 'node:crypto';
import { AUTH_SECRET } from '../auth/constants';
import { v4 as uuidv4 } from 'uuid';
import { AuthenticatedUser } from '../auth/constants';
import { say } from '../common/lang';
import { BottlesService } from '../bottles/bottles.service';
import { InsightsService } from '../insights/insights.service';
import { ExpertReview, ReportLine, ValuationReport } from './report.types';
import { createReportsRepository, REPORTS_REPOSITORY, ReportsRepository } from './reports.repository';

/** Seuil par défaut (EUR) au-delà duquel une revue expert est exigée (#78). */
export const DEFAULT_EXPERT_THRESHOLD = 10_000;

/**
 * Rapports de valorisation (#78), persistés dans Supabase
 * (`valuation_reports`) quand les comptes et la base sont configurés, sinon
 * en mémoire. Le sceau HMAC est calculé sur le rapport tel qu'il est relu.
 */
@Injectable()
export class ReportsService {
  private readonly threshold = Number(process.env.REPORT_EXPERT_THRESHOLD ?? DEFAULT_EXPERT_THRESHOLD);
  private readonly repository: ReportsRepository;

  constructor(
    private readonly bottlesService: BottlesService,
    private readonly insightsService: InsightsService,
    @Optional() @Inject(REPORTS_REPOSITORY) repository?: ReportsRepository,
  ) {
    this.repository = repository ?? createReportsRepository();
  }

  /**
   * Crée un rapport de valorisation à partir de l'état courant de la cave.
   * Au-delà du seuil, le rapport passe en attente de contre-signature expert
   * au lieu d'être publié en statut automatique.
   */
  async createReport(requestedBy: AuthenticatedUser): Promise<ValuationReport> {
    const bottles = await this.bottlesService.getAllBottles(requestedBy.id);
    // Un rapport d'une cave vide ne valorise rien : refusé plutôt que publié à 0 € (#266).
    if (bottles.length === 0) {
      throw new BadRequestException(say(
        'Votre cave est vide : ajoutez au moins une bouteille pour générer un rapport.',
        'Tu bodega está vacía: añade al menos una botella para generar un informe.',
      ));
    }
    const lines: ReportLine[] = [];

    for (const bottle of bottles) {
      const insight = await this.insightsService.getBottleInsight(bottle.id, requestedBy.id);
      lines.push({
        bottleId: bottle.id,
        nom: bottle.nom,
        millesime: bottle.millesime,
        region: bottle.region,
        quantite: bottle.quantite,
        // Rapprochement à confirmer (#254) : cote nulle, hors total et hors seuil expert.
        valeurUnitaireMarche: insight.valuation.estimatedMid,
        basis: insight.valuation.status === 'rapprochement-a-confirmer' ? 'rapprochement-a-confirmer' : insight.valuation.basis,
        ...(insight.marketMatch ? { matchStatus: insight.marketMatch.status } : {}),
        confidenceLevel: insight.confidence.level,
        authenticityVerdict: insight.authenticity.verdict,
      });
    }

    // Centimes : même précision que la colonne `total_market_value` (numeric 14,2).
    const totalMarketValue = Math.round(
      lines.reduce((sum, line) => sum + (line.valeurUnitaireMarche ?? 0) * line.quantite, 0) * 100,
    ) / 100;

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

    return this.repository.insert(report);
  }

  /** Un utilisateur voit ses rapports ; un expert (admin) les voit tous. */
  async listReports(user: AuthenticatedUser): Promise<ValuationReport[]> {
    return this.repository.list(user.role === 'admin' ? undefined : user.id);
  }

  /** Efface de la mémoire les données d'un compte supprimé (#262). */
  forgetOwner(ownerId: string): void {
    this.repository.forgetOwner?.(ownerId);
  }

  async getReport(id: string, user?: AuthenticatedUser): Promise<ValuationReport> {
    const report = await this.repository.findById(id);
    // Un rapport d'un autre utilisateur est indistinguable d'un rapport inexistant.
    if (!report || (user && user.role !== 'admin' && report.requestedById !== user.id)) {
      throw new NotFoundException(`Report ${id} not found`);
    }
    return report;
  }

  /** Contre-signature par un expert accrédité : certification ou rejet (#78). */
  async review(
    id: string,
    expert: AuthenticatedUser,
    decision: 'certifie' | 'rejete',
    accreditation: string,
    comment?: string,
  ): Promise<ValuationReport> {
    const report = await this.getReport(id);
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
      ...(comment !== undefined ? { comment } : {}),
      signedAt,
      signatureHash: '',
    };

    const status = decision === 'certifie' ? 'certifie-expert' : 'rejete-expert';
    review.signatureHash = this.computeSignatureHash({ ...report, status, review });
    const saved = await this.repository.saveReview(id, 'en-attente-expert', status, review);
    if (!saved) {
      throw new ConflictException('Le rapport vient d’être contre-signé par un autre expert');
    }
    return saved;
  }

  /** Recalcule l'empreinte pour vérifier qu'un rapport certifié n'a pas été altéré. */
  verifySignature(report: ValuationReport): boolean {
    if (!report.review) return false;
    return this.computeSignatureHash(report) === report.review.signatureHash;
  }

  private computeSignatureHash(report: ValuationReport): string {
    const review = report.review!;
    const payload = JSON.stringify({
      id: report.id, createdAt: report.createdAt,
      requestedById: report.requestedById, requestedByEmail: report.requestedByEmail,
      lines: report.lines, totalMarketValue: report.totalMarketValue,
      expertThreshold: report.expertThreshold, status: report.status,
      review: {
        expertId: review.expertId, expertName: review.expertName, expertEmail: review.expertEmail,
        accreditation: review.accreditation, decision: review.decision,
        comment: review.comment ?? null, signedAt: review.signedAt,
      },
    });
    return createHmac('sha256', AUTH_SECRET).update('pb-report-v1:' + payload).digest('hex');
  }
}
