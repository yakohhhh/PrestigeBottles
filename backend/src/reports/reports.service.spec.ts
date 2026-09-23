import { ConflictException, NotFoundException } from '@nestjs/common';
import { DEV_DEMO_USER_ID } from '../auth/constants';
import { afterEach, describe, expect, it } from 'vitest';
import { AuthenticatedUser } from '../auth/constants';
import { BottlesService } from '../bottles/bottles.service';
import { InsightsService } from '../insights/insights.service';
import { MarketValuationService } from '../market/market-valuation.service';
import { LocalSnapshotSource } from '../market/sources/local-snapshot.source';
import { ValuationHistoryService } from '../market/valuation-history.service';
import { ReportsService } from './reports.service';

const USER: AuthenticatedUser = {
  id: DEV_DEMO_USER_ID,
  email: 'demo@prestigebottles.fr',
  name: 'Utilisateur Démo',
  role: 'user',
};

const EXPERT: AuthenticatedUser = {
  id: 'expert-1',
  email: 'admin@prestigebottles.fr',
  name: 'Expert Accrédité',
  role: 'admin',
};

async function makeServices(emptyCellar = false) {
  const bottles = new BottlesService();
  if (emptyCellar) {
    for (const bottle of await bottles.getAllBottles(DEV_DEMO_USER_ID)) {
      await bottles.deleteBottle(bottle.id, DEV_DEMO_USER_ID);
    }
  }
  const market = new MarketValuationService([new LocalSnapshotSource()]);
  const insights = new InsightsService(bottles, market, new ValuationHistoryService());
  return { reports: new ReportsService(bottles, insights), bottles };
}

afterEach(() => {
  delete process.env.REPORT_EXPERT_THRESHOLD;
});

describe('ReportsService (#78)', () => {
  it('exige une revue expert au-delà du seuil', async () => {
    const { reports } = await makeServices();
    const report = await reports.createReport(USER);

    // La cave seedée vaut largement plus de 10 000 €.
    expect(report.totalMarketValue).toBeGreaterThan(10000);
    expect(report.status).toBe('en-attente-expert');
    expect(report.lines.length).toBeGreaterThan(0);
    expect(report.requestedByEmail).toBe(USER.email);
  });

  it('publie en statut automatique sous le seuil', async () => {
    const { reports, bottles } = await makeServices(true);
    await bottles.createBottle({
      nom: 'Petite Cuvee',
      appellation: 'Chinon',
      region: 'Loire',
      millesime: '2020',
      quantite: 2,
      valeurUnitaire: 15,
      confiance: 70,
      liquidite: 40,
      tendance12m: 1,
    }, DEV_DEMO_USER_ID);

    const report = await reports.createReport(USER);
    expect(report.totalMarketValue).toBeLessThan(10000);
    expect(report.status).toBe('auto');
  });

  it('certifie un rapport avec identité, accréditation et empreinte (#78 traçabilité)', async () => {
    const { reports } = await makeServices();
    const report = await reports.createReport(USER);

    const certified = reports.review(
      report.id,
      EXPERT,
      'certifie',
      'Expert agréé CNE n°2214',
      'Valorisation conforme aux ventes récentes.',
    );

    expect(certified.status).toBe('certifie-expert');
    expect(certified.review).toMatchObject({
      expertId: EXPERT.id,
      expertName: EXPERT.name,
      expertEmail: EXPERT.email,
      accreditation: 'Expert agréé CNE n°2214',
      decision: 'certifie',
    });
    expect(certified.review!.signedAt).toBeTruthy();
    expect(certified.review!.signatureHash).toMatch(/^[a-f0-9]{64}$/);
    expect(reports.verifySignature(certified)).toBe(true);
  });

  it('détecte l\'altération d\'un rapport certifié', async () => {
    const { reports } = await makeServices();
    const report = await reports.createReport(USER);
    const certified = reports.review(report.id, EXPERT, 'certifie', 'CNE n°2214');

    certified.totalMarketValue += 1000; // altération après signature

    expect(reports.verifySignature(certified)).toBe(false);
  });

  it('permet le rejet motivé par l\'expert', async () => {
    const { reports } = await makeServices();
    const report = await reports.createReport(USER);

    const rejected = reports.review(
      report.id,
      EXPERT,
      'rejete',
      'CNE n°2214',
      'Deux bouteilles à authentifier physiquement.',
    );

    expect(rejected.status).toBe('rejete-expert');
    expect(rejected.review!.decision).toBe('rejete');
  });

  it('refuse une seconde contre-signature', async () => {
    const { reports } = await makeServices();
    const report = await reports.createReport(USER);
    reports.review(report.id, EXPERT, 'certifie', 'CNE n°2214');

    expect(() => reports.review(report.id, EXPERT, 'certifie', 'CNE n°2214')).toThrow(
      ConflictException,
    );
  });

  it('refuse la contre-signature d\'un rapport automatique', async () => {
    process.env.REPORT_EXPERT_THRESHOLD = '99999999';
    const { reports } = await makeServices();
    const report = await reports.createReport(USER);
    expect(report.status).toBe('auto');

    expect(() => reports.review(report.id, EXPERT, 'certifie', 'CNE n°2214')).toThrow(
      ConflictException,
    );
  });

  it('liste les rapports du plus récent au plus ancien et renvoie 404 sinon', async () => {
    const { reports } = await makeServices();
    const first = await reports.createReport(USER);
    const second = await reports.createReport(USER);

    const list = reports.listReports(USER);
    expect(list.map((r) => r.id)).toEqual(expect.arrayContaining([first.id, second.id]));
    expect(() => reports.getReport('missing')).toThrow(NotFoundException);
  });
});

describe('ReportsService — isolation par utilisateur (revue PR #103, P1)', () => {
  it('un utilisateur ne voit pas les rapports des autres, l\'expert admin les voit tous', async () => {
    const { reports } = await makeServices();
    const report = await reports.createReport(USER);

    const stranger: AuthenticatedUser = { id: 'user-x', email: 'x@x.fr', name: 'X', role: 'user' };
    expect(reports.listReports(stranger)).toHaveLength(0);
    expect(() => reports.getReport(report.id, stranger)).toThrow(NotFoundException);

    expect(reports.listReports(EXPERT).map((r) => r.id)).toContain(report.id);
    expect(reports.getReport(report.id, EXPERT).id).toBe(report.id);
    expect(reports.getReport(report.id, USER).id).toBe(report.id);
  });
});


describe('report integrity regression', () => {
  it.each(['accreditation', 'comment', 'expertName', 'expertEmail', 'signedAt'] as const)('detects altered review field %s', async field => {
    const { reports } = await makeServices();
    const report = await reports.createReport(USER);
    reports.review(report.id, EXPERT, 'certifie', 'CNE test', 'Original');
    report.review![field] = 'altered';
    expect(reports.verifySignature(report)).toBe(false);
  });
  it('detects altered report ownership and status', async () => {
    const { reports } = await makeServices();
    const report = await reports.createReport(USER);
    reports.review(report.id, EXPERT, 'certifie', 'CNE test');
    report.requestedByEmail = 'other@example.test';
    expect(reports.verifySignature(report)).toBe(false);
  });
});
