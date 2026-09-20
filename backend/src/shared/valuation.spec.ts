import { describe, expect, it } from 'vitest';
import { estimateValue, trendToPercent } from './valuation';
import { ScanData } from './types';

function makeScan(overrides: Partial<ScanData> = {}): ScanData {
  return {
    rawText: 'CHATEAU MARGAUX 2015',
    confidence: 90,
    detectedDomain: 'Chateau Margaux',
    detectedVintage: 2015,
    detectedAppellation: 'Margaux',
    detectedRegion: 'Bordeaux',
    detectedQuality: 'Grand Cru Classe',
    scannedAt: new Date().toISOString(),
    ...overrides,
  };
}

describe('estimateValue', () => {
  it('retourne une fourchette cohérente (low < mid < high)', () => {
    const result = estimateValue(makeScan());
    expect(result.estimatedLow).toBeLessThan(result.estimatedMid);
    expect(result.estimatedMid).toBeLessThan(result.estimatedHigh);
    expect(result.estimatedLow).toBeGreaterThan(0);
  });

  it('est déterministe pour une même étiquette', () => {
    const a = estimateValue(makeScan());
    const b = estimateValue(makeScan());
    expect(a).toEqual(b);
  });

  it('valorise un domaine connu au-dessus d\'un inconnu comparable', () => {
    const known = estimateValue(makeScan());
    const unknown = estimateValue(
      makeScan({ detectedDomain: 'Domaine Inconnu XYZ', detectedAppellation: 'Sans Appellation' }),
    );
    expect(known.estimatedMid).toBeGreaterThan(unknown.estimatedMid);
  });

  it('borne la confiance à 97 et garde la liquidité dans [15, 98]', () => {
    const result = estimateValue(makeScan({ confidence: 100 }));
    expect(result.confidence).toBeLessThanOrEqual(97);
    expect(result.liquidityScore).toBeGreaterThanOrEqual(15);
    expect(result.liquidityScore).toBeLessThanOrEqual(98);
  });

  it('gère un millésime absent', () => {
    const result = estimateValue(makeScan({ detectedVintage: null }));
    expect(result.estimatedMid).toBeGreaterThan(0);
    expect(result.marketTrend).toBe('stable');
  });
});

describe('trendToPercent', () => {
  it('donne un pourcentage positif pour une tendance up', () => {
    expect(trendToPercent('up', 2015)).toBeGreaterThan(0);
  });

  it('donne un pourcentage négatif pour une tendance down', () => {
    expect(trendToPercent('down', 2013)).toBeLessThan(0);
  });

  it('reste modéré et positif pour une tendance stable', () => {
    const value = trendToPercent('stable', 2018);
    expect(value).toBeGreaterThan(0);
    expect(value).toBeLessThanOrEqual(3.5);
  });

  it('est déterministe', () => {
    expect(trendToPercent('up', 2015)).toBe(trendToPercent('up', 2015));
  });
});
