import { describe, expect, it, vi } from 'vitest';
import { pickMarketWine } from '../market/wine-name';
import { BottleMarketLookupService } from './bottle-lookup.service';
import type { ListMarketWinesParams, MarketWine } from './contract';
import type { MarketQueryService } from './market-query.service';
import { createMarketDataServices } from './create-services';
import { FAITS_PUBLICS_VERSION } from './faits-publics.data';
import { connecteurAvecVentesFictives } from './testing/faits-publics-fictifs';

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
    // « Cristal » désigne aussi Cristal Rosé (connu à un autre millésime) : ambigu même là où
    // seul Cristal a des ventes, sinon un Cristal Rosé 2008 saisi « Cristal » prendrait sa cote (#220).
    expect(pickMarketWine(items, 'Cristal', '2008')).toBeNull();
    expect(pickMarketWine(items.slice(2), 'Cristal', '2008')).toBe(items[2]);
    expect(pickMarketWine(items, 'Louis Roederer Cristal Rosé', '2008')).toBeNull();
    expect(pickMarketWine(items, 'Louis Roederer Cristal Brut Millésimé', '2008')).toBe(items[2]);
    expect(pickMarketWine(items, '  ', '2012')).toBeNull();
  });
});

// Jeu réel complété de ventes fictives : les cas du ticket reposaient sur les lignes de Waddington's, retirées du jeu.
describe('BottleMarketLookupService (mode mémoire, faits publics synchronisés)', () => {
  it('retrouve les ventes de la bouteille saisie, jamais celles d\'un vin voisin', async () => {
    const services = createMarketDataServices({
      databaseConfigured: () => false,
      connectors: [connecteurAvecVentesFictives()],
      fetch: fakeFrankfurter,
      sleep: async () => {},
      now: () => NOW,
    });
    await services.sync.runDue();

    // Dom Pérignon P2, pas Dom Pérignon (vin voisin).
    // 3 lots fictifs + les ventes réelles du relevé du 2026-11-23.
    const p2 = await services.lookup.lookup({ name: 'Dom Pérignon P2', vintage: '2002' });
    expect(p2.match?.wine.wineName).toBe('Dom Pérignon P2');
    expect(p2.salesCount).toBeGreaterThanOrEqual(3);
    expect(p2.summary).toMatch(/\d+ vente\(s\) conclue\(s\)/);

    // Le premier résultat de la recherche est Valbuena 5º : la fiche doit rester celle d'Único.
    // 2 ventes fictives + les ventes réelles du relevé du 2026-11-23 (Bonhams).
    const unico = await services.lookup.lookup({ name: 'Vega Sicilia Único', vintage: '2009' });
    expect(unico.match?.wine.wineName).toBe('Vega Sicilia Único');
    expect(unico.salesCount).toBeGreaterThanOrEqual(2 + 3);

    const cristal = await services.lookup.lookup({ name: 'Louis Roederer Cristal', vintage: '2012' });
    expect(cristal.match?.wine.wineName).toBe('Louis Roederer Cristal');
    expect(cristal.salesCount).toBe(5);

    const ambiguous = await services.lookup.lookup({ name: 'Cristal', vintage: '2012' });
    expect(ambiguous.match).toBeNull();
    expect(ambiguous.salesCount).toBe(0);
  });

  it.each([
    // Cas relevés sur les données (#220) : le vin voisin a des ventes à ce millésime, pas le vin saisi.
    ['Flor de Pingus', '2019'],
    ['Vega Sicilia Unico Reserva Especial', '2009'],
    ['Louis Roederer Cristal Rosé', '2008'],
  ])('« %s %s » : jamais rapprochée du vin voisin', async (name, vintage) => {
    const services = await syncedServices();
    const result = await services.lookup.lookup({ name, vintage });
    expect(result.match).toBeNull();
    expect(result.salesCount).toBe(0);
    expect(result.sources.find((source) => source.id === 'referentiel')?.note).toMatch(/Aucune référence correspondante/);
  });

  it('« Krug Grande Cuvee NV » (alias du référentiel) : ses ventes, celles de Krug Grande Cuvée', async () => {
    const services = await syncedServices();
    const result = await services.lookup.lookup({ name: 'Krug Grande Cuvee', vintage: 'NV' });
    expect(result.match?.wine.wineName).toBe('Krug Grande Cuvée');
    // 5 lots fictifs + les ventes réelles du relevé du 2026-11-23.
    expect(result.salesCount).toBeGreaterThanOrEqual(5 + 3);
  });

  it('millésime transmis par la fiche (moteur) : ce vin-là, sans second rapprochement par nom', async () => {
    const services = await syncedServices();
    const page = await services.query.listWines({ search: 'Louis Roederer Cristal', vintage: '2012', eligibleOnly: false });
    const rioja = page.items.find((wine) => wine.wineName === 'Louis Roederer Cristal')!;

    // Même avec un libellé qui seul ne rapprocherait rien, la référence du moteur est suivie.
    const linked = await services.lookup.lookup({ name: 'Cristal (cave du sous-sol)', vintage: '2012', wineVintageId: rioja.wineVintageId });
    expect(linked.match?.wine.wineVintageId).toBe(rioja.wineVintageId);
    expect(linked.salesCount).toBe(5);

    // Le moteur n'a rien retenu de sûr (null) : aucun second rapprochement par nom, même évident.
    const none = await services.lookup.lookup({ name: 'Louis Roederer Cristal', vintage: '2012', wineVintageId: null });
    expect(none.match).toBeNull();
    expect(none.sources.find((source) => source.id === 'referentiel')?.note).toMatch(/à confirmer sur la fiche/);

    // Millésime incohérent ou identifiant inconnu : aucune référence plutôt qu'un autre vin.
    expect((await services.lookup.lookup({ name: 'Roederer Cristal', vintage: '2004', wineVintageId: rioja.wineVintageId })).match).toBeNull();
    expect(
      (await services.lookup.lookup({ name: 'Roederer Cristal', vintage: '2012', wineVintageId: '00000000-0000-4000-8000-000000000000' })).match,
    ).toBeNull();
  });
});

describe('BottleMarketLookupService : candidats complets (revue #184)', () => {
  it('lit toutes les pages du millésime : le bon vin n\'est jamais écarté par une liste tronquée', async () => {
    const wines: MarketWine[] = Array.from({ length: 150 }, (_, index) => ({
      wineVintageId: `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
      wineName: index === 140 ? 'Domaine Témoin Cuvée Rare' : `Domaine Témoin Cuvée ${index}`,
      vintage: '2015',
      producerName: 'Domaine Témoin',
    })) as unknown as MarketWine[];
    const listWines = vi.fn(async (params: ListMarketWinesParams) => {
      const rows = wines.filter((wine) => !params.vintage || wine.vintage === params.vintage);
      const size = params.pageSize ?? 20;
      const from = ((params.page ?? 1) - 1) * size;
      return { items: rows.slice(from, from + size), total: rows.length, page: params.page ?? 1, pageSize: size, totalPages: Math.ceil(rows.length / size) };
    });
    const wineDetail = vi.fn(async (id: string) => ({ wine: wines.find((wine) => wine.wineVintageId === id)!, sales: [], offers: [], listings: [], valuationHistory: [] }));
    const query = { listWines, wineDetail, sources: async () => [] } as unknown as MarketQueryService;

    const result = await new BottleMarketLookupService(query).lookup({ name: 'Domaine Témoin Cuvée Rare', vintage: '2015' });
    expect(result.match?.wine.wineName).toBe('Domaine Témoin Cuvée Rare');
    expect(listWines).toHaveBeenCalledWith(expect.objectContaining({ vintage: '2015', page: 2, pageSize: 100 }));
  });
});

async function syncedServices() {
  const services = createMarketDataServices({
    databaseConfigured: () => false,
    connectors: [connecteurAvecVentesFictives()],
    fetch: fakeFrankfurter,
    sleep: async () => {},
    now: () => NOW,
  });
  await services.sync.runDue();
  return services;
}
