import { describe, expect, it } from 'vitest';
import { buildDecisionCorpus, decideText, measureCorpus } from './testing/decision-corpus';

/**
 * Mesure du calibrage provisoire (#209) sur le corpus synthétique : part de
 * mauvais vins parmi les « confirmer » ≤ 2 %. Chiffres reportés dans
 * docs/scan.md ; à refaire sur photos réelles (#86).
 */
describe('corpus synthétique de décision', () => {
  const samples = buildDecisionCorpus();
  const { byFamily, total, failures } = measureCorpus(samples);
  const family = (name: string) => byFamily.find((f) => f.family === name)!;

  it('est déterministe', () => {
    expect(buildDecisionCorpus().map((s) => s.text)).toEqual(samples.map((s) => s.text));
    expect(total.total).toBeGreaterThan(1000);
  });

  it('mauvais vins en « confirmer » ≤ 2 %', () => {
    const rate = total.wrongConfirm / Math.max(1, total.confirmer);
    console.table(byFamily.map((f) => ({ ...f, 'mauvais confirmer %': f.confirmer ? ((100 * f.wrongConfirm) / f.confirmer).toFixed(1) : '-' })));
    expect(failures).toEqual([]);
    expect(rate).toBeLessThanOrEqual(0.02);
  }, 60_000);

  it('aucun cas négatif n’est confirmé', () => {
    for (const name of ['negatif-legal', 'negatif-fictif', 'negatif-compose', 'negatif-autre-cuvee']) {
      expect(family(name).confirmer).toBe(0);
    }
  });

  it('les étiquettes lisibles sont confirmées sur le bon vin', () => {
    for (const name of ['propre', 'sans-accents', 'alias']) {
      const measure = family(name);
      expect(measure.confirmer).toBe(measure.total);
      expect(measure.rightWineProposed).toBe(measure.total);
    }
  });

  it('les spiritueux s’abstiennent, hors périmètre (#255)', () => {
    const spirits = samples.filter((s) => s.family === 'spiritueux');
    expect(spirits.length).toBeGreaterThanOrEqual(15);
    for (const sample of spirits) {
      const result = decideText(sample.text);
      expect(result.decision, sample.id).toMatchObject({ outcome: "s'abstenir", code: 'hors-perimetre' });
      expect(result.outOfScope, sample.id).toBe(true);
    }
  });

  it('aucun vin du corpus n’est pris pour un spiritueux', () => {
    const wrong = samples
      .filter((s) => s.family !== 'spiritueux')
      .filter((s) => decideText(s.text).outOfScope)
      .map((s) => s.id);
    expect(wrong).toEqual([]);
  }, 60_000);

  it('avec erreurs OCR, le bon vin reste le plus souvent proposé', () => {
    expect(family('bruit-10').rightWineProposed / family('bruit-10').total).toBeGreaterThanOrEqual(0.8);
    expect(family('bruit-20').rightWineProposed / family('bruit-20').total).toBeGreaterThanOrEqual(0.5);
  });
});
