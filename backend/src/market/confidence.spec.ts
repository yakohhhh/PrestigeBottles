import { describe, expect, it } from 'vitest';
import { computeConfidence, scanOcrConfidence } from './confidence';

describe('computeConfidence (#70)', () => {
  it('donne un score bas et explicite sans comparables', () => {
    const result = computeConfidence({
      comparablesCount: 0,
      sourcesCount: 0,
      dispersionRatio: null,
      medianAgeDays: null,
    });

    expect(result.level).toBe('faible');
    expect(result.score).toBeLessThanOrEqual(30);
    expect(result.reasons.join(' ')).toContain('Aucune vente comparable');
  });

  it('donne un score élevé avec beaucoup de comparables récents et concordants', () => {
    const result = computeConfidence({
      comparablesCount: 8,
      sourcesCount: 4,
      dispersionRatio: 0.04,
      medianAgeDays: 30,
      ocrConfidence: 95,
      hasCondition: true,
    });

    expect(result.level).toBe('eleve');
    expect(result.score).toBeGreaterThanOrEqual(80);
    expect(result.reasons.length).toBeGreaterThanOrEqual(5);
  });

  it('est reproductible pour une même entrée', () => {
    const input = {
      comparablesCount: 4,
      sourcesCount: 2,
      dispersionRatio: 0.12,
      medianAgeDays: 90,
      ocrConfidence: 80,
      hasCondition: false,
    };
    expect(computeConfidence(input)).toEqual(computeConfidence(input));
  });

  it('pénalise la dispersion des prix et l\'explique', () => {
    const tight = computeConfidence({
      comparablesCount: 5,
      sourcesCount: 2,
      dispersionRatio: 0.05,
      medianAgeDays: 60,
    });
    const wide = computeConfidence({
      comparablesCount: 5,
      sourcesCount: 2,
      dispersionRatio: 0.6,
      medianAgeDays: 60,
    });

    expect(wide.score).toBeLessThan(tight.score);
    expect(wide.reasons.join(' ')).toContain('dispersés');
  });

  it('pénalise les signaux d\'incohérence (#73)', () => {
    const clean = computeConfidence({
      comparablesCount: 5,
      sourcesCount: 3,
      dispersionRatio: 0.1,
      medianAgeDays: 45,
    });
    const flagged = computeConfidence({
      comparablesCount: 5,
      sourcesCount: 3,
      dispersionRatio: 0.1,
      medianAgeDays: 45,
      authenticityRiskScore: 80,
    });

    expect(flagged.score).toBeLessThan(clean.score);
    expect(flagged.level).toBe('faible');
    expect(flagged.reasons.join(' ')).toContain('incohérence');
  });

  it('signale l\'absence de saisie de l\'état (#71)', () => {
    const result = computeConfidence({
      comparablesCount: 5,
      sourcesCount: 2,
      dispersionRatio: 0.1,
      medianAgeDays: 45,
      hasCondition: false,
    });
    expect(result.reasons.join(' ')).toContain('État/provenance non renseignés');
  });
});

describe('scanOcrConfidence (#266)', () => {
  it("ignore la confiance d'une bouteille saisie à la main", () => {
    expect(scanOcrConfidence({ confiance: 80 })).toBeUndefined();
  });

  it("retient la confiance d'une bouteille scannée", () => {
    expect(scanOcrConfidence({ confiance: 80, scanEngine: 'tesseract' })).toBe(80);
    expect(scanOcrConfidence({ confiance: 72, scanCorrected: false })).toBe(72);
    expect(scanOcrConfidence({ confiance: 0, scanEngine: 'tesseract' })).toBeUndefined();
  });
});
