import { describe, expect, it } from 'vitest';
import { levenshtein, normalizeLabelText, recognizeAppellation, recognizeKnownWine } from './label-recognition';

describe('normalizeLabelText / levenshtein', () => {
  it('retire accents, casse et ponctuation', () => {
    expect(normalizeLabelText('CHÂTEAU  MARGAUX !')).toBe('chateau margaux');
    expect(normalizeLabelText("Château d'Yquem")).toBe('chateau d yquem');
  });

  it('calcule la distance de Levenshtein', () => {
    expect(levenshtein('margaux', 'margaux')).toBe(0);
    expect(levenshtein('margaux', 'margavx')).toBe(1);
    expect(levenshtein('abc', '')).toBe(3);
  });
});

describe('recognizeKnownWine (scan reconnu)', () => {
  it('reconnaît un domaine malgré les accents (étiquette réelle)', () => {
    const result = recognizeKnownWine('CHÂTEAU MARGAUX\nMARGAUX\nGRAND CRU CLASSÉ\n2015');
    expect(result).toMatchObject({ domain: 'Chateau Margaux', region: 'Bordeaux', match: 'exacte' });
  });

  it('tolère les erreurs OCR typiques (U/V, lettres manquantes)', () => {
    const result = recognizeKnownWine('CHATEAV MARGAVX 2015');
    expect(result).toMatchObject({ domain: 'Chateau Margaux', match: 'approchee' });
    expect(result!.distanceRatio).toBeLessThanOrEqual(0.22);
  });

  it('reconnaît Dom Pérignon avec accent', () => {
    const result = recognizeKnownWine('Dom Pérignon Vintage 2012 Champagne');
    expect(result).toMatchObject({ domain: 'Dom Perignon', region: 'Champagne' });
  });

  it('reconnaît un domaine espagnol et sa région (#197)', () => {
    expect(recognizeKnownWine('LA RIOJA ALTA S.A.\nGRAN RESERVA 904\n2010')).toMatchObject({ domain: 'La Rioja Alta', region: 'Rioja' });
    expect(recognizeKnownWine('VEGA SICILIA\nÚNICO\nRIBERA DEL DUERO 2011')).toMatchObject({ domain: 'Vega Sicilia', region: 'RiberaDelDuero' });
  });

  it('reconnaît un domaine noyé dans du bruit OCR', () => {
    const result = recognizeKnownWine('grand vin \n petrvs \n pomerol mis en bouteille au chateau 2010');
    expect(result?.domain).toBe('Petrus');
  });

  it('ne reconnaît rien dans un texte sans rapport', () => {
    expect(recognizeKnownWine('facture electricite mars 2024 total 78 euros')).toBeNull();
    expect(recognizeKnownWine('')).toBeNull();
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
});
