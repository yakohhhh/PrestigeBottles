import { describe, expect, it } from 'vitest';
import { conditionImpact } from './condition-factors';

describe('conditionImpact (#71)', () => {
  it('est neutre sans information (pas de pénalité de non-saisie)', () => {
    expect(conditionImpact(undefined)).toEqual({ multiplier: 1, adjustments: [] });
    expect(conditionImpact({})).toEqual({ multiplier: 1, adjustments: [] });
  });

  it('valorise la caisse bois d\'origine (OWC) et une cave professionnelle', () => {
    const impact = conditionImpact({ owc: true, storageHistory: 'cave-professionnelle' });
    expect(impact.multiplier).toBeGreaterThan(1);
    expect(impact.adjustments.map((a) => a.factor)).toEqual(
      expect.arrayContaining(['owc', 'storageHistory']),
    );
  });

  it('déprécie un niveau bas et une étiquette abîmée', () => {
    const impact = conditionImpact({ ullage: 'basse-epaule', labelCondition: 'abimee' });
    expect(impact.multiplier).toBeLessThan(0.7);
    expect(impact.adjustments).toHaveLength(2);
    expect(impact.adjustments.every((a) => a.label.length > 0)).toBe(true);
  });

  it('pénalise une température de conservation trop élevée', () => {
    const hot = conditionImpact({ storageTemperature: 24 });
    const warm = conditionImpact({ storageTemperature: 19 });
    const good = conditionImpact({ storageTemperature: 12 });
    expect(hot.multiplier).toBeLessThan(warm.multiplier);
    expect(good.multiplier).toBe(1);
  });

  it('cumule les facteurs de façon multiplicative et documentée', () => {
    const impact = conditionImpact({
      ullage: 'haute-epaule',
      owc: true,
      labelCondition: 'bonne',
      capsuleCondition: 'intacte',
      storageHistory: 'cave-naturelle',
    });
    // 0.93 (ullage) × 1.08 (OWC), les valeurs neutres n'apparaissent pas.
    expect(impact.multiplier).toBeCloseTo(0.93 * 1.08, 3);
    expect(impact.adjustments.map((a) => a.factor).sort()).toEqual(['owc', 'ullage']);
  });
});
