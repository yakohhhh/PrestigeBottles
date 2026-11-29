import { formatDate, formatEur, formatEurCompact, formatNumber, formatPct, formatRelativeTime, formatScore, initials, plural, regionLabel } from '../src/utils/format';

const n = (s: string) => s.replace(/[  ]/g, ' ');

describe('formats', () => {
  it('affiche « — » pour toute valeur absente (jamais de chiffre inventé)', () => {
    for (const value of [null, undefined, NaN, Infinity]) {
      expect(formatEur(value as number)).toBe('—');
      expect(formatNumber(value as number)).toBe('—');
      expect(formatPct(value as number)).toBe('—');
      expect(formatScore(value as number)).toBe('—');
    }
    expect(formatScore(0)).toBe('—');
    expect(formatDate('')).toBe('—');
    expect(formatDate('pas une date')).toBe('—');
  });

  it('euros, nombres et pourcentages à la française', () => {
    expect(n(formatEur(1250))).toBe('1 250 €');
    expect(n(formatEur(12.5, { precise: true }))).toBe('12,50 €');
    expect(n(formatEurCompact(48750))).toBe('49 k€');
    expect(n(formatEurCompact(950))).toBe('950 €');
    expect(formatPct(6.42)).toBe('+6,4 %');
    expect(formatPct(-3)).toBe('-3,0 %');
    expect(formatScore(87.6)).toBe('88/100');
    expect(n(formatNumber(12345))).toBe('12 345');
  });

  it('temps relatif', () => {
    const now = Date.parse('2026-11-29T12:00:00Z');
    expect(formatRelativeTime(now - 10_000, now)).toBe("à l'instant");
    expect(formatRelativeTime(now - 5 * 60_000, now)).toBe('il y a 5 min');
    expect(formatRelativeTime(now - 3 * 3_600_000, now)).toBe('il y a 3 h');
    expect(formatRelativeTime(now - 2 * 86_400_000, now)).toBe('il y a 2 j');
  });

  it('initiales, pluriels et régions', () => {
    expect(initials('Marie Curie', 'm@c.fr')).toBe('MC');
    expect(initials('', 'jean.dupont@exemple.fr')).toBe('JD');
    expect(plural(1, 'bouteille')).toBe('1 bouteille');
    expect(plural(3, 'bouteille')).toBe('3 bouteilles');
    expect(regionLabel('RiberaDelDuero')).toBe('Ribera del Duero');
  });
});
