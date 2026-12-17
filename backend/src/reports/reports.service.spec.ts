import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { seedTestCellar, TEST_OWNER_ID } from '../bottles/testing/cellar.fixture';
import { afterEach, describe, expect, it } from 'vitest';
import { AuthenticatedUser } from '../auth/constants';
import { BottlesService } from '../bottles/bottles.service';
import { InsightsService } from '../insights/insights.service';
import { MarketValuationService } from '../market/market-valuation.service';
import { LocalSnapshotSource } from '../market/sources/local-snapshot.source';
import { ValuationHistoryService } from '../market/valuation-history.service';
import { fakeSupabase } from '../database/testing/fake-supabase';
import { reportFromRow, SupabaseReportsRepository, ValuationReportRow } from './reports.repository';
import { ReportsService } from './reports.service';

const USER: AuthenticatedUser = {
  id: TEST_OWNER_ID,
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
  if (!emptyCellar) await seedTestCellar(bottles);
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

  it("refuse de générer un rapport sur une cave vide (#266)", async () => {
    const { reports } = await makeServices(true);
    await expect(reports.createReport(USER)).rejects.toBeInstanceOf(BadRequestException);
    await expect(reports.createReport(USER)).rejects.toThrow(/cave est vide/);
    expect(await reports.listReports(USER)).toEqual([]);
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
    }, TEST_OWNER_ID);

    const report = await reports.createReport(USER);
    expect(report.totalMarketValue).toBeLessThan(10000);
    expect(report.status).toBe('auto');
  });

  it('une ligne sans ventes comparables reste sans cote et hors du total', async () => {
    const { reports, bottles } = await makeServices(true);
    await bottles.createBottle({
      nom: 'Petrus', appellation: 'Pomerol', region: 'Bordeaux', millesime: '2010',
      quantite: 1, valeurUnitaire: 3000, confiance: 0, liquidite: 0, tendance12m: 0,
    }, TEST_OWNER_ID);
    await bottles.createBottle({
      nom: 'Terres de Schistes', appellation: 'Saint-Joseph', region: 'Rhone', millesime: '2018',
      quantite: 4, valeurUnitaire: 25, confiance: 0, liquidite: 0, tendance12m: 0,
    }, TEST_OWNER_ID);

    const report = await reports.createReport(USER);
    const unquoted = report.lines.find((l) => l.nom === 'Terres de Schistes')!;
    const petrus = report.lines.find((l) => l.nom === 'Petrus')!;
    expect(unquoted.valeurUnitaireMarche).toBeNull();
    expect(unquoted.basis).toBe('donnees-insuffisantes');
    expect(petrus.valeurUnitaireMarche).toBeGreaterThan(3000);
    expect(report.totalMarketValue).toBe(petrus.valeurUnitaireMarche);
  });

  it('certifie un rapport avec identité, accréditation et empreinte (#78 traçabilité)', async () => {
    const { reports } = await makeServices();
    const report = await reports.createReport(USER);

    const certified = await reports.review(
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
    const certified = await reports.review(report.id, EXPERT, 'certifie', 'CNE n°2214');

    certified.totalMarketValue += 1000; // altération après signature

    expect(reports.verifySignature(certified)).toBe(false);
  });

  it('permet le rejet motivé par l\'expert', async () => {
    const { reports } = await makeServices();
    const report = await reports.createReport(USER);

    const rejected = await reports.review(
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
    await reports.review(report.id, EXPERT, 'certifie', 'CNE n°2214');

    await expect(reports.review(report.id, EXPERT, 'certifie', 'CNE n°2214')).rejects.toBeInstanceOf(ConflictException);
  });

  it('refuse la contre-signature d\'un rapport automatique', async () => {
    process.env.REPORT_EXPERT_THRESHOLD = '99999999';
    const { reports } = await makeServices();
    const report = await reports.createReport(USER);
    expect(report.status).toBe('auto');

    await expect(reports.review(report.id, EXPERT, 'certifie', 'CNE n°2214')).rejects.toBeInstanceOf(ConflictException);
  });

  it('liste les rapports du plus récent au plus ancien et renvoie 404 sinon', async () => {
    const { reports } = await makeServices();
    const first = await reports.createReport(USER);
    const second = await reports.createReport(USER);

    const list = await reports.listReports(USER);
    expect(list.map((r) => r.id)).toEqual(expect.arrayContaining([first.id, second.id]));
    await expect(reports.getReport('missing')).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('ReportsService — isolation par utilisateur (revue PR #103, P1)', () => {
  it('un utilisateur ne voit pas les rapports des autres, l\'expert admin les voit tous', async () => {
    const { reports } = await makeServices();
    const report = await reports.createReport(USER);

    const stranger: AuthenticatedUser = { id: 'user-x', email: 'x@x.fr', name: 'X', role: 'user' };
    expect(await reports.listReports(stranger)).toHaveLength(0);
    await expect(reports.getReport(report.id, stranger)).rejects.toBeInstanceOf(NotFoundException);

    expect((await reports.listReports(EXPERT)).map((r) => r.id)).toContain(report.id);
    expect((await reports.getReport(report.id, EXPERT)).id).toBe(report.id);
    expect((await reports.getReport(report.id, USER)).id).toBe(report.id);
  });
});


describe('report integrity regression', () => {
  it.each(['accreditation', 'comment', 'expertName', 'expertEmail', 'signedAt'] as const)('detects altered review field %s', async field => {
    const { reports } = await makeServices();
    const report = await reports.createReport(USER);
    await reports.review(report.id, EXPERT, 'certifie', 'CNE test', 'Original');
    report.review![field] = 'altered';
    expect(reports.verifySignature(report)).toBe(false);
  });
  it('detects altered report ownership and status', async () => {
    const { reports } = await makeServices();
    const report = await reports.createReport(USER);
    await reports.review(report.id, EXPERT, 'certifie', 'CNE test');
    report.requestedByEmail = 'other@example.test';
    expect(reports.verifySignature(report)).toBe(false);
  });
});

// ─── Dépôt Supabase (client simulé) ──────────────────────────────────────────

/** jsonb ne conserve pas l'ordre des clés : clés triées par longueur puis octets. */
function asJsonb<T>(value: T): T {
  if (Array.isArray(value)) return value.map(asJsonb) as T;
  if (!value || typeof value !== 'object') return value;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => a.length - b.length || (a < b ? -1 : a > b ? 1 : 0));
  return Object.fromEntries(entries.map(([k, v]) => [k, asJsonb(v)])) as T;
}

/** Table `valuation_reports` simulée : relit comme PostgREST (dates +00:00, numeric arrondi). */
function fakeReportsTable() {
  const rows = new Map<string, ValuationReportRow>();
  return fakeSupabase((query) => {
    const inserted = query.call('insert')?.[0] as ValuationReportRow | undefined;
    if (inserted) {
      const row: ValuationReportRow = {
        ...inserted,
        lines: asJsonb(inserted.lines),
        total_market_value: Number(inserted.total_market_value).toFixed(2),
        created_at: inserted.created_at.replace('Z', '000+00:00'),
      };
      rows.set(row.id, row);
      return { data: row };
    }
    const id = query.all('eq').find(([column]) => column === 'id')?.[1] as string | undefined;
    const patch = query.call('update')?.[0] as Partial<ValuationReportRow> | undefined;
    if (patch && id) {
      const current = rows.get(id);
      const expected = query.all('eq').find(([column]) => column === 'status')?.[1];
      if (!current || current.status !== expected) return { data: null };
      const next = { ...current, ...patch, review: asJsonb(patch.review ?? null) };
      rows.set(id, next);
      return { data: next };
    }
    if (id) return { data: rows.get(id) ?? null };
    const owner = query.all('eq').find(([column]) => column === 'owner_id')?.[1];
    return { data: [...rows.values()].filter((row) => owner === undefined || row.owner_id === owner) };
  });
}

describe('SupabaseReportsRepository', () => {
  const OWNER = { ...USER, id: '5e4d3c2b-1a09-4f8e-9d7c-6b5a4f3e2d1c' };

  async function persistedServices() {
    const table = fakeReportsTable();
    const bottles = new BottlesService();
    await seedTestCellar(bottles, OWNER.id);
    const market = new MarketValuationService([new LocalSnapshotSource()]);
    const insights = new InsightsService(bottles, market, new ValuationHistoryService());
    return { reports: new ReportsService(bottles, insights, new SupabaseReportsRepository(table.db)), table };
  }

  it('garde un sceau valide après relecture depuis la base (jsonb réordonné, dates normalisées)', async () => {
    const { reports } = await persistedServices();
    const report = await reports.createReport(OWNER);
    expect(report.createdAt).toMatch(/Z$/);

    const certified = await reports.review(report.id, EXPERT, 'certifie', 'CNE n°2214', 'Conforme.');
    expect(certified.status).toBe('certifie-expert');

    const reread = await reports.getReport(report.id, OWNER);
    expect(reports.verifySignature(reread)).toBe(true);
    expect(reports.verifySignature({ ...reread, totalMarketValue: reread.totalMarketValue + 1 })).toBe(false);
  });

  it('n’accepte qu’une contre-signature même entre deux experts simultanés', async () => {
    const { reports } = await persistedServices();
    const report = await reports.createReport(OWNER);
    const results = await Promise.allSettled([
      reports.review(report.id, EXPERT, 'certifie', 'CNE n°1'),
      reports.review(report.id, { ...EXPERT, id: 'expert-2' }, 'rejete', 'CNE n°2'),
    ]);
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(results.find((result) => result.status === 'rejected')).toMatchObject({ reason: expect.any(ConflictException) });
  });

  it('filtre la liste par propriétaire, sauf pour l’expert', async () => {
    const { reports, table } = await persistedServices();
    await reports.createReport(OWNER);
    await reports.listReports(OWNER);
    await reports.listReports(EXPERT);
    const lists = table.queries.filter((query) => query.operation === 'select' && query.call('order'));
    expect(lists[0].has('eq', 'owner_id', OWNER.id)).toBe(true);
    expect(lists[1].all('eq')).toEqual([]);
    await expect(reports.getReport('pas-un-uuid', OWNER)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('convertit une ligne en rapport', () => {
    expect(reportFromRow({
      id: 'r', owner_id: 'o', requested_by_email: 'a@b.c', lines: null, total_market_value: '12.50',
      expert_threshold: '10000.00', status: 'auto', review: null, created_at: '2026-10-18T08:00:00+00:00',
    })).toEqual({
      id: 'r', requestedById: 'o', requestedByEmail: 'a@b.c', lines: [], totalMarketValue: 12.5,
      expertThreshold: 10000, status: 'auto', createdAt: '2026-10-18T08:00:00.000Z',
    });
  });
});
