import { describe, expect, it } from 'vitest';
import {
  appellationInfo,
  detectAgingMention,
  detectAppellation,
  detectFormat,
  detectOriginLevel,
  detectProducerLine,
  detectVintage,
  isLegalLine,
  pickDomainLine,
  splitLines,
} from './label-parsing';
import { normalizeLabelText } from '../shared/label-recognition';
import { SPANISH_VOCABULARY_VERSION } from './spanish-vocabulary';

/**
 * Étiquettes espagnoles synthétiques (#208) : textes tels que l'OCR les rend,
 * mentions légales comprises. Corpus réel de photos : en attente (#86).
 */

const LEGAL_LINES = [
  'CONTIENE SULFITOS',
  'Contiene Sulfitos',
  'contiene anhídrido sulfuroso',
  'Embotellado en la propiedad',
  'EMBOTELLADO POR',
  'Elaborado y embotellado por',
  'Producto de España',
  'PRODUCT OF SPAIN',
  'Denominación de Origen Calificada',
  'DENOMINACIÓN DE ORIGEN',
  'Consejo Regulador',
  'Vino Tinto',
  'Alc. 14% vol',
  'R.E. 1234-LO',
  'Vino de la Tierra',
  'Vino de Pago',
  'Mis en bouteille au château',
  'Contains sulphites',
  'Estate bottled by',
];

describe('vocabulaire espagnol versionné', () => {
  it('porte une version', () => {
    expect(SPANISH_VOCABULARY_VERSION).toMatch(/^es-\d{4}-\d{2}-\d{2}$/);
  });

  it.each(LEGAL_LINES)('« %s » est une mention légale', (line) => {
    expect(isLegalLine(normalizeLabelText(line))).toBe(true);
  });

  it.each(LEGAL_LINES)('« %s » n’est jamais retenu comme producteur', (line) => {
    expect(detectProducerLine([line], null)).toBeNull();
    expect(pickDomainLine([line], null)).toBeNull();
  });

  it('ignore toutes les mentions légales d’une contre-étiquette', () => {
    expect(detectProducerLine(LEGAL_LINES, 'Rioja')).toBeNull();
  });
});

describe('producteur espagnol', () => {
  it.each([
    [['CONTIENE SULFITOS', 'BODEGAS Y VIÑEDOS ALIÓN', 'RIBERA DEL DUERO'], 'Bodegas y Viñedos Alión'],
    [['Contiene Sulfitos', 'Clos i Terrasses', 'Priorat'], 'Clos i Terrasses'],
    [['Gran Vino de Bodegas Muga', 'Rioja'], 'Bodegas Muga'],
    [['Embotellado en la propiedad', 'CELLER DEL ROURE', 'Valencia'], 'Celler del Roure'],
    [['FINCA DOFÍ', 'PRIORAT'], 'Finca Dofí'],
    [['Señorío de Sarría', 'Navarra'], 'Señorío de Sarría'],
    [['MARQUÉS DE MURRIETA', 'CASTILLO YGAY', 'GRAN RESERVA'], 'Marqués de Murrieta'],
  ])('%j → %s', (lines, expected) => {
    expect(detectProducerLine(lines, detectAppellation(lines))).toBe(expected);
  });

  it('ne prend pas une mention de vieillissement pour un nom', () => {
    expect(pickDomainLine(['GRAN RESERVA', 'RESERVA ESPECIAL', 'VINO TINTO CRIANZA'], null)).toBeNull();
  });
});

describe('millésime ancré sur Cosecha / Añada / Vendimia', () => {
  const now = new Date('2026-11-12T00:00:00Z');

  it.each([
    ['FUNDADA EN 1970\nBODEGAS EJEMPLO\nCOSECHA 2015', 2015],
    ['Fundada en 1970 · Cosecha 2015', 2015],
    ['DESDE 1890\nRIOJA\n2012', 2012],
    ['AÑADA 2010\nPriorat', 2010],
    ['Vendimia 2019', 2019],
    ['Collita 2017', 2017],
    ['Cosecha de 2016', 2016],
    ['Since 1864 — Vintage 2014', 2014],
    ['Millésime 2016', 2016],
    ['CHÂTEAU MARGAUX\n2015', 2015],
    ['FUNDADA EN 1970', null],
    ['desde 1890', null],
    ['Gran Reserva', null],
    ['Cosecha 2031', null],
    ['facture 1899', null],
  ])('%j → %s', (text, expected) => {
    expect(detectVintage(text, now)).toBe(expected);
  });
});

describe('mention de vieillissement', () => {
  it.each([
    [['GRAN RESERVA'], 'Gran Reserva'],
    [['Rioja', 'Reserva', '2016'], 'Reserva'],
    [['CRIANZA'], 'Crianza'],
    [['Roble'], 'Roble'],
    [['Vino Joven'], 'Joven'],
    [['GRAN RESERVA 904'], 'Gran Reserva'],
    [['VEGA SICILIA', 'RESERVA ESPECIAL'], null],
    [['Elaborado con uvas seleccionadas para una gran reserva de larga guarda en barrica'], null],
    [['Château Margaux'], null],
  ])('%j → %s', (lines, expected) => {
    expect(detectAgingMention(lines)).toBe(expected);
  });
});

describe('appellations et niveau d’origine', () => {
  it.each([
    [['Denominación de Origen Calificada', 'RIOJA'], 'Rioja', 'DOCa'],
    [['RIOJA', 'Gran Reserva'], 'Rioja', 'DOCa'],
    [['D.O. Rioja'], 'Rioja', 'DOCa'],
    [['PRIORAT', 'DOQ'], 'Priorat', 'DOCa'],
    [['Denominació d’Origen Qualificada Priorat'], 'Priorat', 'DOCa'],
    [['D.O. RIBERA DEL DUERO'], 'Ribera del Duero', 'DO'],
    [['CAVA', 'Brut Nature'], 'Cava', 'DO'],
    [['Denominación de Origen Cava'], 'Cava', 'DO'],
    [['TORO'], 'Toro', 'DO'],
    [['Vino de la Tierra de Castilla y León'], 'Castilla y León', 'IGP'],
    [['APPELLATION MARGAUX CONTRÔLÉE'], 'Margaux', 'AOP'],
  ])('%j → %s (%s)', (lines, appellation, level) => {
    const found = detectAppellation(lines);
    expect(found).toBe(appellation);
    expect(detectOriginLevel(lines, found)).toBe(level);
  });

  it('donne aux appellations espagnoles leur région de la taxonomie, jamais « Autre » (#197)', () => {
    expect(appellationInfo('Rioja')).toMatchObject({ region: 'Rioja', country: 'ES', level: 'DOCa' });
    expect(appellationInfo('Ribera del Duero')).toMatchObject({ region: 'RiberaDelDuero', country: 'ES', level: 'DO' });
    expect(appellationInfo('Penedès')).toMatchObject({ region: 'Penedes', country: 'ES', level: 'DO' });
    expect(appellationInfo('Jerez-Xérès-Sherry')).toMatchObject({ region: 'Jerez', country: 'ES', level: 'DO' });
    // DO sans région propre dans la taxonomie : « Autres régions d'Espagne ».
    expect(appellationInfo('Rueda')).toMatchObject({ region: 'EspagneAutre', country: 'ES', level: 'DO' });
    expect(appellationInfo('Navarra')).toMatchObject({ region: 'EspagneAutre', country: 'ES' });
    // DO ajoutée à wine-database par #197 : espagnole, pas une AOC française.
    expect(appellationInfo('Jerez')).toMatchObject({ region: 'Jerez', country: 'ES', level: null });
    expect(appellationInfo('Margaux')).toMatchObject({ region: 'Bordeaux', country: 'FR', level: 'AOP' });
  });

  it('reconnaît la mention Vino de Pago', () => {
    expect(detectOriginLevel(['DOMINIO DE VALDEPUSA', 'Vino de Pago'], null)).toBe('VP');
  });

  it('ne lit pas Cava dans un mot plus long', () => {
    expect(detectAppellation(['Excavación de la bodega'])).toBeNull();
  });

  it('ne déduit aucun niveau sans mention ni appellation', () => {
    expect(detectOriginLevel(['Bodegas Ejemplo'], null)).toBeNull();
  });
});

describe('format lu sur l’étiquette', () => {
  it.each([
    ['75 cl', 'bouteille', 750],
    ['℮ 75cl', 'bouteille', 750],
    ['750 ml', 'bouteille', 750],
    ['750ML 14% vol', 'bouteille', 750],
    ['1,5 L', 'magnum', 1500],
    ['1.5l', 'magnum', 1500],
    ['150 cl', 'magnum', 1500],
    ['MAGNUM', 'magnum', 1500],
    ['37,5 cl', 'demi-bouteille', 375],
    ['Media botella', 'demi-bouteille', 375],
    ['3 L', 'double-magnum', 3000],
    ['Doble Magnum', 'double-magnum', 3000],
    ['50 cl', null, 500],
  ])('« %s » → %s (%i ml)', (text, format, volumeMl) => {
    expect(detectFormat(text)).toEqual({ format, volumeMl });
  });

  it.each(['13,5% vol', 'Rioja 2015', '75 cl\n1,5 L', ''])('aucun format certain pour « %s »', (text) => {
    expect(detectFormat(text)).toBeNull();
  });
});

describe('contre-étiquette complète', () => {
  const label = splitLines([
    'CONTIENE SULFITOS',
    'BODEGAS Y VIÑEDOS ALIÓN',
    'FUNDADA EN 1970',
    'RIBERA DEL DUERO',
    'Denominación de Origen',
    'COSECHA 2015',
    'Embotellado en la propiedad',
    'Producto de España · 75 cl · 14,5% vol',
  ].join('\n'));

  it('lit producteur, appellation, niveau, millésime et format', () => {
    const appellation = detectAppellation(label);
    expect(detectProducerLine(label, appellation)).toBe('Bodegas y Viñedos Alión');
    expect(appellation).toBe('Ribera del Duero');
    expect(detectOriginLevel(label, appellation)).toBe('DO');
    expect(detectVintage(label.join('\n'))).toBe(2015);
    expect(detectFormat(label.join('\n'))).toEqual({ format: 'bouteille', volumeMl: 750 });
  });
});
