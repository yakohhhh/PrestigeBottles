import { describe, expect, it } from 'vitest';
import { REFERENTIEL_WINES } from '../market-data/referentiel.data';
import { slugify } from '../market-data/normalize';
import {
  buildRecognitionIndex,
  fuzzyTolerance,
  levenshtein,
  matchTerms,
  normalizeLabelText,
  recognizeAppellation,
  referentielIndex,
} from './label-recognition';

describe('normalizeLabelText / levenshtein', () => {
  it('retire accents, casse et ponctuation', () => {
    expect(normalizeLabelText('CHÂTEAU  MARGAUX !')).toBe('chateau margaux');
    expect(normalizeLabelText("Château d'Yquem")).toBe('chateau d yquem');
    expect(normalizeLabelText('Bodegas y Viñedos Alión')).toBe('bodegas y vinedos alion');
  });

  it('calcule la distance de Levenshtein', () => {
    expect(levenshtein('margaux', 'margaux')).toBe(0);
    expect(levenshtein('margaux', 'margavx')).toBe(1);
    expect(levenshtein('abc', '')).toBe(3);
  });
});

describe('fuzzyTolerance : erreurs tolérées proportionnelles à la longueur (#209)', () => {
  it.each([
    [3, 0], [5, 0], [6, 1], [8, 1], [9, 2], [13, 2], [14, 3], [30, 3],
  ])('%i lettres → %i erreur(s)', (letters, expected) => {
    expect(fuzzyTolerance(letters)).toBe(expected);
  });
});

describe('index de reconnaissance construit depuis le référentiel', () => {
  const index = referentielIndex();

  it('contient tous les vins du référentiel, identifiés par leur slug', () => {
    expect(index.wines.size).toBe(new Set(REFERENTIEL_WINES.map((wine) => slugify(wine.name))).size);
    for (const wine of REFERENTIEL_WINES) expect(index.wines.get(slugify(wine.name))?.name).toBe(wine.name);
  });

  it('regroupe les cuvées par producteur (Vega Sicilia : 3 cuvées)', () => {
    expect(index.byProducer.get('vega sicilia')?.map((wine) => wine.name)).toEqual([
      'Vega Sicilia Único',
      'Vega Sicilia Valbuena 5º',
      'Vega Sicilia Único Reserva Especial',
    ]);
  });

  it('accepte une liste de vins quelconque', () => {
    const small = buildRecognitionIndex([
      { producer: 'Bodega Test', name: 'Cuvée Test', appellation: null, wineType: 'vin_rouge', region: 'EspagneAutre', country: 'ES', classification: null, aliases: ['Alias Test'] },
    ]);
    expect(small.wines.size).toBe(1);
    expect(matchTerms('ALIAS TEST 2015', small).map((m) => m.wineIds)).toEqual([['cuvee-test']]);
  });
});

describe('matchTerms', () => {
  const index = referentielIndex();
  const wineIdsOf = (text: string, match: 'exacte' | 'approchee' = 'exacte') =>
    [...new Set(matchTerms(text, index).filter((m) => m.kind === 'cuvee' && m.match === match).flatMap((m) => m.wineIds))];

  it('reconnaît un vin malgré les accents et la casse', () => {
    expect(wineIdsOf('CHÂTEAU MARGAUX\nMARGAUX\nGRAND CRU CLASSÉ\n2015')).toEqual(['chateau-margaux']);
  });

  it('reconnaît un vin espagnol et sa région (#197)', () => {
    expect(wineIdsOf('LA RIOJA ALTA S.A.\nGRAN RESERVA 904\n2010')).toEqual(['la-rioja-alta-gran-reserva-904']);
    expect(index.wines.get('la-rioja-alta-gran-reserva-904')).toMatchObject({ region: 'Rioja', country: 'ES' });
    expect(index.byProducer.get('vega sicilia')?.every((wine) => wine.region === 'RiberaDelDuero')).toBe(true);
  });

  it('tolère les erreurs OCR typiques (U/V) sur un nom long', () => {
    expect(wineIdsOf('CHATEAV MARGAVX 2015', 'approchee')).toContain('chateau-margaux');
  });

  it('reconnaît un vin noyé dans du bruit OCR (Petrus, 6 lettres, 1 erreur)', () => {
    expect(wineIdsOf('grand vin \n petrvs \n pomerol mis en bouteille au chateau 2010', 'approchee')).toContain('petrus');
  });

  it.each(['RIO JALON', 'Bodegas Rio Jalon', 'TALON', 'SALONS', 'jalon'])('« %s » ne devient jamais Salon', (text) => {
    expect(matchTerms(text, index).flatMap((m) => m.wineIds)).not.toContain('salon-blanc-de-blancs-le-mesnil');
  });

  it('les noms de 5 lettres ou moins ne sont reconnus qu’exactement', () => {
    expect(matchTerms('KRUC', index).some((m) => m.term === 'krug')).toBe(false);
    expect(matchTerms('KRUG', index).some((m) => m.term === 'krug' && m.match === 'exacte')).toBe(true);
  });

  it('écarte un nom contenu dans un nom plus long reconnu (Pingus ⊂ Flor de Pingus)', () => {
    expect(wineIdsOf('FLOR DE PINGUS\nRibera del Duero')).toEqual(['flor-de-pingus']);
    expect(wineIdsOf('VEGA SICILIA ÚNICO RESERVA ESPECIAL')).toEqual(['vega-sicilia-unico-reserva-especial']);
  });

  it.each([
    ['CHÂTEAU LATOUR-MARTILLAC', 'chateau-latour'],
    ['Château La Fleur-Pétrus', 'petrus'],
    ['CHÂTEAU PAVIE-MACQUIN', 'chateau-pavie'],
  ])('« %s » : nom composé, jamais une lecture exacte de %s', (text, wineId) => {
    expect(wineIdsOf(text)).not.toContain(wineId);
    expect(matchTerms(text, index).some((m) => m.wineIds.includes(wineId) && m.compound)).toBe(true);
  });

  it('reconnaît un nom à trait d’union du référentiel (Haut-Brion)', () => {
    expect(wineIdsOf('CHÂTEAU HAUT-BRION\nPessac-Léognan')).toEqual(['chateau-haut-brion']);
  });

  it('ne reconnaît rien dans un texte sans rapport', () => {
    expect(matchTerms('facture electricite mars 2024 total 78 euros', index)).toEqual([]);
    expect(matchTerms('', index)).toEqual([]);
  });

  it('Opus One : vin de Napa Valley (Oakville), pas de Margaux', () => {
    expect(wineIdsOf('OPUS ONE\nNapa Valley\n2018')).toEqual(['opus-one']);
    expect(index.wines.get('opus-one')).toMatchObject({ appellation: 'Oakville', country: 'US', region: 'Autre' });
  });
});

describe('recognizeAppellation', () => {
  it('privilégie l\'appellation la plus spécifique', () => {
    expect(recognizeAppellation('SAINT-ÉMILION GRAND CRU 2016')).toBe('Saint-Emilion Grand Cru');
  });

  it('reconnaît une appellation accentuée', () => {
    expect(recognizeAppellation('appellation côte-rôtie contrôlée')).toBe('Cote-Rotie');
  });

  it('tolère une petite erreur OCR', () => {
    expect(recognizeAppellation('CHATEAUNEUF DU PAPF 2018')).toBe('Chateauneuf-du-Pape');
  });

  it('retourne null sans correspondance fiable', () => {
    expect(recognizeAppellation('vin de table quelconque')).toBeNull();
  });

  it('ne reconnaît que des mots entiers', () => {
    expect(recognizeAppellation('Excavación', ['Cava'])).toBeNull();
    expect(recognizeAppellation('CAVA Brut', ['Cava'])).toBe('Cava');
  });
});
