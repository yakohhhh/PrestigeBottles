import { describe, expect, it } from 'vitest';
import { ValuationReport } from '../reports/report.types';
import { SuccessionNarrativeService } from './succession-narrative.service';

function makeReport(overrides: Partial<ValuationReport> = {}): ValuationReport {
  return {
    id: 'rep-1',
    createdAt: '2026-09-20T10:00:00.000Z',
    requestedById: 'user-1',
    requestedByEmail: 'demo@prestigebottles.fr',
    lines: [
      {
        bottleId: 'b1', nom: 'Petrus', millesime: '2010', region: 'Bordeaux',
        quantite: 1, valeurUnitaireMarche: 3500, basis: 'ventes-comparables',
        confidenceLevel: 'eleve', authenticityVerdict: 'ok',
      },
      {
        bottleId: 'b2', nom: 'Dom Perignon', millesime: '2012', region: 'Champagne',
        quantite: 6, valeurUnitaireMarche: 210, basis: 'ventes-comparables',
        confidenceLevel: 'moyen', authenticityVerdict: 'ok',
      },
      {
        bottleId: 'b3', nom: 'Vin Douteux', millesime: '2035', region: 'Loire',
        quantite: 2, valeurUnitaireMarche: null, basis: 'donnees-insuffisantes',
        confidenceLevel: 'faible', authenticityVerdict: 'suspect',
      },
    ],
    totalMarketValue: 3500 + 6 * 210,
    expertThreshold: 10000,
    status: 'auto',
    ...overrides,
  };
}

describe('SuccessionNarrativeService (#88)', () => {
  it('génère un récit structuré avec les chiffres du rapport', () => {
    const narrative = new SuccessionNarrativeService().generate(makeReport());

    expect(narrative.reportId).toBe('rep-1');
    expect(narrative.sections.length).toBeGreaterThanOrEqual(4);

    const fullText = narrative.sections.map((s) => `${s.heading} ${s.text}`).join('\n');
    expect(fullText).toContain('9 bouteilles');
    expect(fullText).toContain('3 références');
    // toLocaleString('fr-FR') utilise une espace fine insécable comme séparateur.
    expect(fullText).toMatch(/4\s760\s€/);
    expect(fullText).toContain('Petrus 2010');
    expect(fullText).toContain('Bordeaux');
  });

  it("signale les références sans cote (données insuffisantes) exclues du total", () => {
    const base = makeReport();
    const report = makeReport({
      lines: [
        ...base.lines,
        {
          bottleId: 'b4', nom: 'Terres de Schistes', millesime: '2018', region: 'Rhone',
          quantite: 3, valeurUnitaireMarche: null, basis: 'donnees-insuffisantes',
          confidenceLevel: 'faible', authenticityVerdict: 'ok',
        },
      ],
    });
    const text = new SuccessionNarrativeService().generate(report).sections.map((s) => s.text).join('\n');

    expect(text).toContain('1 référence (3 bouteilles)');
    expect(text).toContain('données insuffisantes');
    expect(text).not.toContain('barème');
    // Une ligne sans cote n'apparaît pas dans la répartition chiffrée.
    expect(text).not.toMatch(/Rhone \(0/);
  });

  it('mentionne les références à confiance faible et les incohérences (#70/#73)', () => {
    const narrative = new SuccessionNarrativeService().generate(makeReport());
    const reliability = narrative.sections.find((s) => s.heading.includes('Fiabilité'))!;

    expect(reliability.text).toContain('confiance faible');
    expect(reliability.text).toContain('incohérence');
  });

  it('adapte le statut : rapport certifié avec preuve (#78)', () => {
    const certified = makeReport({
      status: 'certifie-expert',
      review: {
        expertId: 'exp-1',
        expertName: 'Expert Accrédité',
        expertEmail: 'admin@prestigebottles.fr',
        accreditation: 'CNE n°2214',
        decision: 'certifie',
        signedAt: '2026-09-21T09:00:00.000Z',
        signatureHash: 'a'.repeat(64),
      },
    });
    const narrative = new SuccessionNarrativeService().generate(certified);
    const status = narrative.sections.find((s) => s.heading.includes('Statut'))!;

    expect(status.text).toContain('Expert Accrédité');
    expect(status.text).toContain('CNE n°2214');
    expect(status.text).toContain('aaaaaaaaaaaaaaaa');
  });

  it('signale l\'attente d\'expert au-delà du seuil', () => {
    const narrative = new SuccessionNarrativeService().generate(
      makeReport({ status: 'en-attente-expert' }),
    );
    const status = narrative.sections.find((s) => s.heading.includes('Statut'))!;
    expect(status.text).toContain('attente de contre-signature');
  });

  it('est déterministe (hors horodatage de génération)', () => {
    const service = new SuccessionNarrativeService();
    const a = service.generate(makeReport());
    const b = service.generate(makeReport());
    expect(a.sections).toEqual(b.sections);
  });
});

describe('SuccessionNarrativeService — finitions (#266)', () => {
  const text = (report: ValuationReport) =>
    new SuccessionNarrativeService().generate(report).sections.map((s) => s.text).join('\n');

  it('nomme les régions par leur libellé, jamais par leur code', () => {
    const report = makeReport({
      lines: [
        {
          bottleId: 'b1', nom: 'Pingus', millesime: '2015', region: 'RiberaDelDuero',
          quantite: 1, valeurUnitaireMarche: 1200, basis: 'ventes-comparables',
          confidenceLevel: 'eleve', authenticityVerdict: 'ok',
        },
        {
          bottleId: 'b2', nom: 'Vin de pays', millesime: '2019', region: 'Autre',
          quantite: 2, valeurUnitaireMarche: 20, basis: 'ventes-comparables',
          confidenceLevel: 'moyen', authenticityVerdict: 'ok',
        },
      ],
      totalMarketValue: 1240,
    });
    const narrative = text(report);
    expect(narrative).toContain('Ribera del Duero');
    expect(narrative).toContain('Autres régions');
    expect(narrative).not.toContain('RiberaDelDuero');
    expect(narrative).not.toMatch(/\bAutre \(/);
  });

  it("n'annonce pas « 0 € » quand aucune ligne n'a de cote", () => {
    const report = makeReport({
      lines: [
        {
          bottleId: 'b1', nom: 'Inconnu', millesime: '2018', region: 'Rioja',
          quantite: 3, valeurUnitaireMarche: null, basis: 'donnees-insuffisantes',
          confidenceLevel: 'faible', authenticityVerdict: 'ok',
        },
      ],
      totalMarketValue: 0,
    });
    const narrative = text(report);
    expect(narrative).not.toMatch(/0\s€/);
    expect(narrative).toContain('sans valeur de marché estimable');
    // Ni « cette estimation » ni « ce total » : il n'y en a pas.
    expect(narrative).not.toMatch(/cette estimation|ce total/i);
  });
});
