import { describe, expect, it } from 'vitest';
import { pickMarketWine } from '../market/wine-name';
import { FaitsPublicsConnector } from './connectors/faits-publics.connector';
import { createMarketDataServices } from './create-services';
import { FAITS_PUBLICS_VERSION } from './faits-publics.data';

const DAY = 86_400_000;
const NOW = new Date(`${FAITS_PUBLICS_VERSION}T12:00:00Z`);
const FAKE_RATES: Record<string, number> = {
  USD: 1.1, GBP: 0.85, CHF: 0.95, HKD: 8.6, SGD: 1.45, JPY: 160, AUD: 1.65, CAD: 1.5, CNY: 7.8, SEK: 11.4, NOK: 11.7, DKK: 7.46, NZD: 1.8, KRW: 1480, ZAR: 20,
};

/** Frankfurter simulé : séries `/{début}..{fin}` sur les jours ouvrés. */
async function fakeFrankfurter(url: string): Promise<Response> {
  const match = url.match(/\/(\d{4}-\d{2}-\d{2})\.\.(\d{4}-\d{2}-\d{2})\?base=EUR&symbols=([A-Z,]+)/);
  if (!match) return new Response('{"message":"indisponible"}', { status: 503 });
  const [, start, end, symbols] = match;
  const rates: Record<string, Record<string, number>> = {};
  for (let t = Date.parse(`${start}T00:00:00Z`); t <= Date.parse(`${end}T00:00:00Z`); t += DAY) {
    const day = new Date(t);
    if (day.getUTCDay() === 0 || day.getUTCDay() === 6) continue;
    rates[day.toISOString().slice(0, 10)] = Object.fromEntries(symbols.split(',').map((code) => [code, FAKE_RATES[code]]));
  }
  return new Response(JSON.stringify({ amount: 1, base: 'EUR', start_date: start, end_date: end, rates }), { status: 200 });
}

describe('pickMarketWine (bouteille de cave → vin du marché)', () => {
  const items = [
    { wineName: 'Louis Roederer Cristal Rosé', vintage: '2012' },
    { wineName: 'Louis Roederer Cristal', vintage: '2012' },
    { wineName: 'Louis Roederer Cristal', vintage: '2008' },
  ];

  it('retient le nom identique (casse, accents, ponctuation ignorés) et le bon millésime', () => {
    expect(pickMarketWine(items, 'louis roederer CRISTAL', '2012')).toBe(items[1]);
    expect(pickMarketWine(items, 'Louis Roederer Cristal Rose', '2012')).toBe(items[0]);
    expect(pickMarketWine(items, 'Louis Roederer Cristal', '2008')).toBe(items[2]);
    expect(pickMarketWine(items, 'Louis Roederer Cristal', '2010')).toBeNull();
  });

  it('un libellé partiel ne rapproche que s\'il ne désigne qu\'un vin', () => {
    expect(pickMarketWine(items, 'Cristal', '2012')).toBeNull();
    expect(pickMarketWine(items, 'Cristal', '2008')).toBe(items[2]);
    expect(pickMarketWine(items, 'Louis Roederer Cristal Brut Millésimé', '2008')).toBe(items[2]);
    expect(pickMarketWine(items, '  ', '2012')).toBeNull();
  });
});

describe('BottleMarketLookupService (mode mémoire, faits publics synchronisés)', () => {
  it('retrouve les ventes de la bouteille saisie, jamais celles d\'un vin voisin', async () => {
    const services = createMarketDataServices({
      databaseConfigured: () => false,
      connectors: [new FaitsPublicsConnector()],
      fetch: fakeFrankfurter,
      sleep: async () => {},
      now: () => NOW,
    });
    await services.sync.runDue();

    // Dom Pérignon P2, pas Dom Pérignon (vin voisin).
    const p2 = await services.lookup.lookup({ name: 'Dom Pérignon P2', vintage: '2002' });
    expect(p2.match?.wine.wineName).toBe('Dom Pérignon P2');
    expect(p2.salesCount).toBe(3);
    expect(p2.summary).toContain('3 vente(s) conclue(s)');

    // Le premier résultat de la recherche est Valbuena 5º : la fiche doit rester celle d'Único.
    const unico = await services.lookup.lookup({ name: 'Vega Sicilia Único', vintage: '2009' });
    expect(unico.match?.wine.wineName).toBe('Vega Sicilia Único');
    expect(unico.salesCount).toBe(2);

    const cristal = await services.lookup.lookup({ name: 'Louis Roederer Cristal', vintage: '2012' });
    expect(cristal.match?.wine.wineName).toBe('Louis Roederer Cristal');
    expect(cristal.salesCount).toBe(5);

    const ambiguous = await services.lookup.lookup({ name: 'Cristal', vintage: '2012' });
    expect(ambiguous.match).toBeNull();
    expect(ambiguous.salesCount).toBe(0);
  });
});
