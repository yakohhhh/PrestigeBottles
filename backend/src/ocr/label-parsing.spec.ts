import { describe, expect, it } from 'vitest';
import { isValidGtin } from './barcode';
import { detectAppellation, detectQuality, mergeOcrTexts, pickDomainLine, splitLines, toTitleCase } from './label-parsing';

// Textes réellement produits par Tesseract sur la contre-étiquette
// « Terre de Schistes — Saint-Joseph » (passe sur le haut de l'étiquette,
// puis passes sur l'étiquette entière).
const TOP_PASS = 'mr ETES\nTERRE DE SCHISTES\nSaint-F oseph';
const TOP_PASS_AUTO = '22e PER\nTERRE DE SCHISTES';
const FULL_PASS = [
  "APPELLATION D'ORIGINE PROTEGEE",
  'Un grand cru des Côtes-du-Rhône',
  '“<ptentrionales situé au nord du departs',
  'ment de l’Ardèche. Le vignoble est',
  'Mise en b outer les ÿ J Ja propriété',
  'par CSD à F-07340',
  'Produit de France',
].join('\n');

describe('analyse du texte OCR d’une étiquette', () => {
  const lines = splitLines(mergeOcrTexts([TOP_PASS, TOP_PASS_AUTO, FULL_PASS]));

  it('fusionne les passes sans doublons', () => {
    expect(lines.filter((line) => line === 'TERRE DE SCHISTES')).toHaveLength(1);
  });

  it('reconnaît une appellation calligraphiée mal lue, pas celle citée dans une phrase', () => {
    expect(detectAppellation(lines)).toBe('Saint-Joseph');
  });

  it('ne lit pas « grand cru » dans une phrase de description', () => {
    expect(detectQuality(lines)).toBe('Inconnu');
    expect(detectQuality(['Grand Cru Classé'])).toBe('Grand Cru Classe');
  });

  it('retient le nom de la cuvée, pas une mention légale ni du bruit OCR', () => {
    expect(pickDomainLine(lines, 'Saint-Joseph')).toBe('Terre de Schistes');
    expect(pickDomainLine(splitLines(FULL_PASS), null)).toBeNull();
  });

  it('privilégie la mention « Appellation X Contrôlée »', () => {
    expect(detectAppellation(['Grand vin de Bordeaux', 'APPELLATION MARGAUX CONTRÔLÉE'])).toBe('Margaux');
  });

  it('met en forme les noms en capitales', () => {
    expect(toTitleCase("CHATEAU D'YQUEM")).toBe("Chateau d'Yquem");
  });
});

describe('isValidGtin', () => {
  it('vérifie la clé de contrôle EAN-13', () => {
    expect(isValidGtin('3760093623957')).toBe(true);
    expect(isValidGtin('3760093623958')).toBe(false);
    expect(isValidGtin('12345')).toBe(false);
  });
});
