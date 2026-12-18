import { describe, expect, it } from 'vitest';
import { computeDrinkWindow } from '../market/drink-window';
import { lang, langOf, say, withLang } from './lang';

describe('langue des textes serveur (#203)', () => {
  it('parle français hors requête (cron, scripts)', () => {
    expect(lang()).toBe('fr');
    expect(say('Bonjour', 'Hola')).toBe('Bonjour');
  });

  it("parle espagnol dans une requête en espagnol, y compris après un await", async () => {
    const said = await withLang('es', async () => {
      await new Promise((resolve) => setTimeout(resolve, 1));
      return say('Bonjour', 'Hola');
    });
    expect(said).toBe('Hola');
    expect(lang()).toBe('fr');
  });

  it("n'accepte que fr et es depuis l'en-tête", () => {
    expect(langOf('es')).toBe('es');
    expect(langOf('fr')).toBe('fr');
    expect(langOf('en')).toBeNull();
    expect(langOf(['es'])).toBeNull();
  });

  it('traduit les libellés calculés', () => {
    const year = new Date().getFullYear();
    const range = { fromYear: year + 6, toYear: year + 30, source: 'grapeminds' };
    expect(withLang('es', () => computeDrinkWindow(range, String(year - 2))!.label)).toContain('guarda');
    expect(computeDrinkWindow(range, String(year - 2))!.label).toContain('garde');
  });
});
