import { describe, expect, it } from 'vitest';
import { REFERENTIEL_WINES } from '../market-data/referentiel.data';
import { differsByVariant, identifyKnownWine, pickMarketWine, unexplainedWords, wineNameTokens, type KnownWine } from './wine-name';

const KNOWN: KnownWine[] = REFERENTIEL_WINES.map((wine) => ({ name: wine.name, aliases: wine.aliases, producer: wine.producer }));

/** Couples réels du référentiel : le nom du premier contient tous les mots du second. */
const NEIGHBOURS = REFERENTIEL_WINES.flatMap((longer) =>
  REFERENTIEL_WINES.filter((shorter) => {
    if (shorter === longer) return false;
    const big = new Set(wineNameTokens(longer.name));
    const small = wineNameTokens(shorter.name);
    return small.length < big.size && small.every((token) => big.has(token));
  }).map((shorter) => [longer.name, shorter.name] as const),
);

const item = (wineName: string, vintage: string) => ({ wineName, vintage });

describe('pickMarketWine : jamais le marché d\'un vin voisin (#220)', () => {
  it.each([
    // Cas vérifiés sur les données (fiche bouteille et estimation explicable).
    ['Flor de Pingus', '2019', [item('Pingus', '2019'), item('Flor de Pingus', '2010')]],
    ['Vega Sicilia Unico Reserva Especial', '2009', [item('Vega Sicilia Único', '2009'), item('Vega Sicilia Único Reserva Especial', 'NV')]],
    ['Louis Roederer Cristal Rosé', '2008', [item('Louis Roederer Cristal', '2008'), item('Louis Roederer Cristal Rosé', '2012')]],
  ])('« %s %s » : aucun rapprochement, même sans référentiel', (name, vintage, items) => {
    expect(pickMarketWine(items, name, vintage)).toBeNull();
    expect(pickMarketWine(items, name, vintage, { known: KNOWN })).toBeNull();
    // Même quand le vin saisi n'apparaît à aucun millésime du marché.
    expect(pickMarketWine(items.slice(0, 1), name, vintage)).toBeNull();
    expect(pickMarketWine(items.slice(0, 1), name, vintage, { known: KNOWN })).toBeNull();
  });

  it.each(NEIGHBOURS)('« %s » absent au millésime : jamais « %s »', (longer, shorter) => {
    expect(pickMarketWine([item(shorter, '2015')], longer, '2015', { known: KNOWN })).toBeNull();
  });

  it.each(NEIGHBOURS)('« %s » seul au millésime : jamais pris pour « %s »', (longer, shorter) => {
    expect(pickMarketWine([item(longer, '2015')], shorter, '2015', { known: KNOWN })).toBeNull();
  });

  it.each(REFERENTIEL_WINES.map((wine) => [wine.name]))('« %s » : retrouvé parmi tous les vins du référentiel', (name) => {
    const items = REFERENTIEL_WINES.map((wine) => item(wine.name, '2015'));
    expect(pickMarketWine(items, name, '2015', { known: KNOWN })?.wineName).toBe(name);
    expect(pickMarketWine(items, name.toUpperCase(), '2015')?.wineName).toBe(name);
  });

  it.each(REFERENTIEL_WINES.flatMap((wine) => wine.aliases.map((alias) => [alias, wine.name])))(
    'alias « %s » : « %s » ou rien, jamais un autre vin',
    (alias, owner) => {
      const items = REFERENTIEL_WINES.map((wine) => item(wine.name, '2015'));
      const picked = pickMarketWine(items, alias, '2015', { known: KNOWN });
      if (picked) expect(picked.wineName).toBe(owner);
    },
  );

  it('alias sans ambiguïté : « La Rioja Alta 904 » a bien son marché (même vin que la cote)', () => {
    const items = [item('La Rioja Alta Gran Reserva 904', '2010'), item('La Rioja Alta Gran Reserva 890', '2010')];
    expect(pickMarketWine(items, 'La Rioja Alta 904', '2010', { known: KNOWN })).toBe(items[0]);
    expect(pickMarketWine(items, 'La Rioja Alta 890', '2010', { known: KNOWN })).toBe(items[1]);
    expect(pickMarketWine(items, 'La Rioja Alta', '2010', { known: KNOWN })).toBeNull();
    // Le vin identifié n'existe pas à ce millésime : rien, pas son voisin.
    expect(pickMarketWine([items[1]], 'La Rioja Alta 904', '2010', { known: KNOWN })).toBeNull();
  });

  it('libellé saisi plus précis : seulement des mentions génériques en plus, jamais un autre nom', () => {
    const items = [item('Château Haut-Brion', '2010')];
    expect(pickMarketWine(items, 'Château Haut-Brion Grand Cru Classé', '2010')).toBe(items[0]);
    expect(pickMarketWine(items, 'Château La Mission Haut-Brion', '2010')).toBeNull();
    expect(pickMarketWine(items, 'Château La Mission Haut-Brion', '2010', { known: KNOWN })).toBeNull();
  });

  it('libellé saisi moins précis : refusé si un autre vin connu le contient aussi', () => {
    const items = [item('Vega Sicilia Valbuena 5º', '2014')];
    expect(pickMarketWine(items, 'Valbuena', '2014', { known: KNOWN })).toBe(items[0]);
    expect(pickMarketWine([item('Vega Sicilia Único', '2014')], 'Vega Sicilia', '2014', { known: KNOWN })).toBeNull();
  });
});

describe('identifyKnownWine', () => {
  it.each([
    ['Flor de Pingus', 'Flor de Pingus', 'exact'],
    ['PINGUS', 'Pingus', 'exact'],
    ['Dominio de Pingus Flor de Pingus', 'Flor de Pingus', 'alias'],
    ['Unico Reserva Especial', 'Vega Sicilia Único Reserva Especial', 'alias'],
    ['Cristal Rose', 'Louis Roederer Cristal Rosé', 'alias'],
    ['La Rioja Alta 904', 'La Rioja Alta Gran Reserva 904', 'alias'],
    ['Dom Perignon P2', 'Dom Pérignon P2', 'exact'],
    // Mêmes mots dans un autre ordre, « Domaine » ignoré (#254) : le Chambertin, pas le Clos de Bèze.
    ['Chambertin Armand Rousseau', 'Domaine Armand Rousseau Chambertin', 'alias'],
    ['Armand Rousseau Chambertin', 'Domaine Armand Rousseau Chambertin', 'alias'],
  ] as const)('« %s » → « %s » (%s)', (typed, name, method) => {
    expect(identifyKnownWine(typed, KNOWN)).toMatchObject({ wine: { name }, method });
  });

  it.each([['Cristal'], ['Roederer Cristal'], ['Unico'], ['Dominio de Pingus'], ['Inconnu'], ['  '], ['Chambertin Rousseau']])(
    '« %s » : alias ambigu ou inconnu, aucun vin',
    (typed) => {
      expect(identifyKnownWine(typed, KNOWN)).toBeNull();
    },
  );
});

describe('vocabulaire des variantes', () => {
  it.each([
    ['Flor de Pingus', 'Pingus'],
    ['Vega Sicilia Único Reserva Especial', 'Vega Sicilia Único'],
    ['Louis Roederer Cristal Rosé', 'Louis Roederer Cristal'],
    ['Dom Pérignon P2', 'Dom Pérignon'],
    ['Pavillon Rouge du Château Margaux', 'Château Margaux'],
    ['Muga Prado Enea Gran Reserva', 'Muga Prado Enea'],
  ])('« %s » ≠ « %s »', (left, right) => {
    expect(differsByVariant(left, right)).toBe(true);
    expect(differsByVariant(right, left)).toBe(true);
  });

  it('mentions génériques, années et fautes de frappe ne séparent pas deux libellés', () => {
    expect(differsByVariant('Château Margaux', 'chateau margaux')).toBe(false);
    expect(unexplainedWords('Louis Roederer Cristal Brut Millésimé 2008', ['Louis Roederer Cristal'])).toEqual([]);
    expect(unexplainedWords('Chateau Margau', ['Château Margaux'])).toEqual([]);
    expect(unexplainedWords('Château La Mission Haut-Brion', ['Château Haut-Brion'])).toEqual(['mission']);
    expect(unexplainedWords('La Rioja Alta 904', ['La Rioja Alta Gran Reserva 890'])).toEqual(['904']);
  });
});
