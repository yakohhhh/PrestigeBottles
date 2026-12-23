import { describe, expect, it } from 'vitest';
import { REFERENTIEL_WINES } from '../market-data/referentiel.data';
import { slugify } from '../market-data/normalize';
import { compatibleAppellation, DECISION_THRESHOLDS, identifyWine, isNoisyReading, legibleShare, sameAppellation, type IdentificationInput } from './scan-decision';
import { decideText } from './testing/decision-corpus';

const SPANISH_WINES = REFERENTIEL_WINES.filter((wine) => wine.country === 'ES');

function input(overrides: Partial<IdentificationInput>): IdentificationInput {
  return { text: '', appellation: null, producerLine: null, barcode: null, barcodeWine: null, product: null, outOfScope: false, engine: 'tesseract', ...overrides };
}

describe('décision du scan — critères d’acceptation (#209)', () => {
  it('« Vega Sicilia » propose ses 3 cuvées, sans en choisir aucune', () => {
    const result = decideText('VEGA SICILIA\nRIBERA DEL DUERO\nCOSECHA 2010');
    expect(result.decision).toMatchObject({ outcome: 'corriger', code: 'producteur-multi-cuvees' });
    expect(result.confirmed).toBe(false);
    expect(result.wine).toBeNull();
    expect(result.candidates.map((c) => c.wineId).sort()).toEqual([
      'vega-sicilia-unico',
      'vega-sicilia-unico-reserva-especial',
      'vega-sicilia-valbuena-5',
    ]);
    expect(result.candidates.every((c) => c.match === 'producteur')).toBe(true);
    expect(result.decision.reason).toContain('choisissez');
  });

  it('le référentiel compte bien 155 vins espagnols', () => {
    expect(SPANISH_WINES).toHaveLength(155);
  });

  it.each(SPANISH_WINES.map((wine) => [wine.name, wine] as const))('reconnaît « %s » (étiquette espagnole)', (_name, wine) => {
    const text = [
      'CONTIENE SULFITOS',
      wine.name.toUpperCase(),
      ...(wine.appellation ? [wine.appellation.toUpperCase(), 'Denominación de Origen'] : []),
      'COSECHA 2015',
      'Embotellado en la propiedad',
      'Producto de España',
    ].join('\n');
    const result = decideText(text);
    expect(result.decision.outcome).toBe('confirmer');
    expect(result.wine?.wineId).toBe(slugify(wine.name));
  });

  it.each([
    'Contiene Sulfitos',
    'CONTIENE SULFITOS\nEMBOTELLADO EN LA PROPIEDAD\nPRODUCTO DE ESPAÑA',
    'Contiene Sulfitos\nRioja\nGran Reserva\nCosecha 2012',
    'Contiene Sulfitos\nDenominación de Origen Calificada',
    'CONTIENE SULFITOS\nBODEGAS EJEMPLO\nRIOJA',
  ])('« Contiene Sulfitos » ne donne jamais « confirmer » (%j)', (text) => {
    const result = decideText(text);
    expect(result.decision.outcome).not.toBe('confirmer');
    expect(result.displayName?.toLowerCase() ?? '').not.toContain('sulfitos');
  });

  it('« RIO JALON » ne devient pas Salon', () => {
    const result = decideText('BODEGAS RIO JALON\nCALATAYUD\n2016');
    expect(result.candidates.map((c) => c.wineId)).not.toContain('salon-blanc-de-blancs-le-mesnil');
    expect(result.decision.outcome).not.toBe('confirmer');
  });

  it('Opus One : reconnu avec son appellation américaine', () => {
    const result = decideText('OPUS ONE\nNAPA VALLEY\n2018');
    expect(result.decision.outcome).toBe('confirmer');
    expect(result.wine).toMatchObject({ wineId: 'opus-one', appellation: 'Oakville', country: 'US' });
  });
});

describe('décision du scan — règles', () => {
  it('s’abstient pour un spiritueux', () => {
    const result = identifyWine(input({ text: 'CHATEAU MARGAUX', outOfScope: true }));
    expect(result.decision).toMatchObject({ outcome: "s'abstenir", code: 'hors-perimetre' });
    expect(result.outOfScope).toBe(true);
  });

  it('s’abstient pour un spiritueux lu sur l’étiquette, sans code-barres (#255)', () => {
    const result = decideText('COGNAC HENNESSY XO 40% VOL');
    expect(result.decision).toMatchObject({ outcome: "s'abstenir", code: 'hors-perimetre' });
    expect(result.decision.reason).toContain('Spiritueux : hors périmètre');
    expect(result.decision.reason).toContain('40\u00a0% vol');
    expect(result).toMatchObject({ outOfScope: true, wine: null, confirmed: false, candidates: [], displayName: null });
    expect(decideText('LONDON DRY GIN\n70 cl').decision.reason).toContain('«\u00a0gin\u00a0»');
  });

  it('ne prend pas un vin pour un spiritueux : titre de vin lu, ou cuvée du référentiel lue exactement', () => {
    // Porto muté à l'eau-de-vie : le titre de 20 % vol l'emporte sur le mot « brandy ».
    expect(decideText('VINTAGE PORT 2017\nfortified with grape brandy\n20% vol').outOfScope).toBe(false);
    // Cuvée du référentiel lue exactement : un mot bruité ne la fait pas refuser.
    const margaux = decideText('CHÂTEAU MARGAUX\nMARGAUX\nGIN 2015');
    expect(margaux.outOfScope).toBe(false);
    expect(margaux.decision.code).not.toBe('hors-perimetre');
    // Code-barres de l'index local : il prime sur l'étiquette.
    const barcode = identifyWine(input({ text: 'RHUM 40% vol', barcode: '1', barcodeWine: { wineId: 'chateau-margaux', name: 'Château Margaux', producer: 'Château Margaux' } }));
    expect(barcode.outOfScope).toBe(false);
  });

  it('s’abstient sans texte, en distinguant OCR indisponible et image illisible', () => {
    expect(identifyWine(input({ text: '', engine: null })).decision.code).toBe('ocr-indisponible');
    expect(identifyWine(input({ text: '  ', engine: 'tesseract' })).decision.code).toBe('texte-illisible');
  });

  it('confirme un code-barres connu de l’index local', () => {
    const result = identifyWine(input({ text: '', barcode: '3760093623957', barcodeWine: { wineId: 'pingus', name: 'Pingus', producer: 'Dominio de Pingus' } }));
    expect(result.decision).toMatchObject({ outcome: 'confirmer', code: 'code-barres-local' });
    expect(result.wine).toMatchObject({ wineId: 'pingus', appellation: 'Ribera del Duero' });
    expect(result.decision.reason).toContain('3760093623957');
  });

  it('confirme un vin hors référentiel connu par son code-barres (données de marché)', () => {
    const result = identifyWine(input({ barcode: '8410000000001', barcodeWine: { wineId: 'vin-importe', name: 'Vin Importé', producer: 'Producteur' } }));
    expect(result).toMatchObject({ confirmed: true, wine: { wineId: 'vin-importe', name: 'Vin Importé' } });
  });

  it('corrige quand l’étiquette contredit le code-barres', () => {
    const result = identifyWine(input({
      text: 'FLOR DE PINGUS\nRibera del Duero',
      appellation: 'Ribera del Duero',
      barcode: '3760093623957',
      barcodeWine: { wineId: 'contador', name: 'Contador', producer: 'Bodega Contador' },
    }));
    expect(result.decision).toMatchObject({ outcome: 'corriger', code: 'code-barres-contredit' });
    expect(result.candidates.map((c) => c.wineId)).toEqual(['contador', 'flor-de-pingus']);
  });

  it.each([
    ['nom complet', 'VEGA SICILIA ÚNICO\n2010', null],
    ['producteur', 'VEGA SICILIA\nÚNICO\n2010', null],
    ['appellation', 'PINGUS\n2015', 'Ribera del Duero'],
  ])('confirme une cuvée exacte corroborée (%s)', (_proof, text, appellation) => {
    const result = identifyWine(input({ text, appellation }));
    expect(result.decision).toMatchObject({ outcome: 'confirmer', code: 'cuvee-exacte' });
  });

  it('corrige un nom court sans producteur ni appellation', () => {
    const result = identifyWine(input({ text: 'PINGUS' }));
    expect(result.decision).toMatchObject({ outcome: 'corriger', code: 'nom-court' });
    expect(result.candidates.map((c) => c.wineId)).toEqual(['pingus']);
    expect(result.confirmed).toBe(false);
  });

  it('corrige quand l’appellation lue n’est pas celle du vin', () => {
    const result = identifyWine(input({ text: 'PINGUS\nRIOJA', appellation: 'Rioja' }));
    expect(result.decision).toMatchObject({ outcome: 'corriger', code: 'appellation-contraire' });
  });

  it('corrige une cuvée ambiguë (nom plus long lu de façon approchée)', () => {
    const result = decideText('PAV1LLON R0UGE DU CHATEAU MARGAUX\nMARGAUX\n2015');
    expect(result.decision).toMatchObject({ outcome: 'corriger', code: 'cuvee-ambigue' });
    expect(result.candidates.map((c) => c.wineId)).toEqual(['chateau-margaux', 'pavillon-rouge-du-chateau-margaux']);
  });

  it('corrige quand plusieurs cuvées d’un producteur sont lues', () => {
    const result = decideText('CHÂTEAU LATOUR\nLES FORTS DE LATOUR\nPauillac');
    expect(result.decision).toMatchObject({ outcome: 'corriger', code: 'plusieurs-cuvees' });
    expect(result.candidates).toHaveLength(2);
  });

  it('producteur à cuvée unique au référentiel : proposition à valider, jamais confirmée', () => {
    // Bodegas Mauro compte deux cuvées depuis l'extension espagnole : Protos n'en a qu'une au référentiel.
    const result = decideText('BODEGAS PROTOS\nCOSECHA 2016\nRibera del Duero');
    expect(result.decision).toMatchObject({ outcome: 'corriger', code: 'producteur-cuvee-unique' });
    expect(result.candidates.map((c) => c.wineId)).toEqual(['protos-gran-reserva']);
  });

  it('lecture approchée : proposition à vérifier', () => {
    const result = decideText('CHATEAV MARGAVX\n2015');
    expect(result.decision).toMatchObject({ outcome: 'corriger', code: 'lecture-approchee' });
    expect(result.candidates[0].wineId).toBe('chateau-margaux');
  });

  it('nom composé contenant un nom connu : à vérifier', () => {
    const result = decideText('CHÂTEAU LATOUR-MARTILLAC\nPessac-Léognan\n2016');
    expect(result.decision).toMatchObject({ outcome: 'corriger', code: 'nom-compose' });
  });

  it('vin hors référentiel : nom lu proposé, sans cuvée', () => {
    const result = decideText('CONTIENE SULFITOS\nBODEGAS Y VIÑEDOS EJEMPLO\nRIBERA DEL DUERO');
    expect(result.decision).toMatchObject({ outcome: 'corriger', code: 'hors-referentiel' });
    expect(result.displayName).toBe('Bodegas y Viñedos Ejemplo');
    expect(result.candidates).toEqual([]);
  });

  it('mentions légales seules : s’abstenir', () => {
    expect(decideText('Contiene sulfitos\nProducto de España').decision).toMatchObject({ outcome: "s'abstenir", code: 'rien-de-fiable' });
  });

  it('la fiche Open Food Facts corrobore une cuvée courte', () => {
    const result = identifyWine(input({ text: 'PINGUS', product: { name: 'Pingus 2015', brand: 'Dominio de Pingus' } }));
    expect(result.decision.outcome).toBe('confirmer');
  });

  it('chaque décision porte sa raison et la version des seuils', () => {
    for (const text of ['VEGA SICILIA', 'PINGUS', 'Contiene sulfitos', 'CHÂTEAU MARGAUX']) {
      const { decision } = decideText(text);
      expect(decision.reason.length).toBeGreaterThan(10);
      expect(decision.thresholdsVersion).toBe(DECISION_THRESHOLDS.version);
    }
  });
});

describe('sameAppellation', () => {
  it.each([
    ['Saint-Émilion Grand Cru', 'Saint-Emilion', true],
    ['Ribera del Duero', 'RIBERA DEL DUERO', true],
    ['Rioja', 'Ribera del Duero', false],
  ])('%s / %s → %s', (a, b, expected) => {
    expect(sameAppellation(a, b)).toBe(expected);
  });
});

describe('compatibleAppellation', () => {
  it.each([
    ['Napa Valley', { appellation: 'Oakville', region: 'Autre' }, true],
    ['Bourgogne', { appellation: 'Chambertin', region: 'Bourgogne' }, true],
    ['Margaux', { appellation: 'Margaux', region: 'Bordeaux' }, true],
    ['Rioja', { appellation: 'Ribera del Duero', region: 'RiberaDelDuero' }, false],
    ['Autre', { appellation: 'Barolo', region: 'Autre' }, false],
    ['Rioja', { appellation: null, region: 'Rioja' }, true],
    // Taxonomie des régions (#197) : libellé de la région admis, jamais « Autre » ni « EspagneAutre ».
    ['Vallée du Rhône', { appellation: 'Hermitage', region: 'Rhone' }, true],
    ['Castilla y León', { appellation: 'Ribera del Duero', region: 'RiberaDelDuero' }, false],
    ['EspagneAutre', { appellation: 'Rueda', region: 'EspagneAutre' }, false],
    ["Autres régions d'Espagne", { appellation: 'Rueda', region: 'EspagneAutre' }, false],
    ['Autres régions', { appellation: 'Barolo', region: 'Autre' }, false],
  ] as const)('%s / %o → %s', (read, wine, expected) => {
    expect(compatibleAppellation(read, wine)).toBe(expected);
  });
});

/**
 * Lecture Tesseract (spa+fra+eng) d'une vraie photo de Petrus 1973, bouteille
 * entière dans le cadre (Wikimedia Commons, « Petrus 1973 J1.jpg », CC BY-SA
 * 3.0) : essai du 2026-12-21, docs/mesures/scan-essai-moteurs-2026-12-21.md.
 * Texte copié tel quel : aucun mot de l'étiquette n'y figure.
 */
const NOISY_READING = "a Y\nv\nE\n4\ny\na\nNS\nUm:\nAS\nD:\nre M\na hi >\n7 24 ED\n224 Ue E\nda\nPa Sg 5 € 4;\n: | - f ;\nra\nan\nLe\ne 4 Za D CU 8 :\nCRS EA Y\nYa e FAD NE 3\nWE LHe 00sess: = = : FHL\n\\ UE \\ NIN ani = (3 edad 208 :\nNL E Stn = STEEN NS\n197 SE = N= \\\nUE S ARIES == FY des\n1 == [== Y > —\nE ges 0: == A ==\num NT A y 3) A\nNe e 7 14\n€ 4 V4\n3 Va\n1 ( ;\nHE =\", -\n(D) ef 4 -\nLL Ur / f Es\nAA Y\nGN» |\nNU\nY / “a ú\nsense QE";

describe('lecture trop bruitée : aucun nom tiré du bruit (essai du 2026-12-21)', () => {
  it('une lecture ratée de photo réelle est reconnue comme du bruit', () => {
    expect(legibleShare(NOISY_READING).share).toBeLessThan(0.2);
    expect(isNoisyReading(NOISY_READING)).toBe(true);
  });

  it('s’abstient en demandant une photo plus proche, au lieu de proposer « Crs Ea Y » comme vin absent du référentiel', () => {
    const result = decideText(NOISY_READING);
    expect(result.decision).toMatchObject({ outcome: "s'abstenir", code: 'photo-peu-lisible' });
    expect(result.decision.reason).toContain('rapprochez-vous');
    expect(result.displayName).toBeNull();
    expect(result.candidates).toEqual([]);
  });

  it.each([
    ['étiquette lue hors référentiel', 'CONTIENE SULFITOS\nBODEGAS Y VIÑEDOS EJEMPLO\nRIBERA DEL DUERO', 'hors-referentiel'],
    ['mentions légales seules', 'Contiene sulfitos\nProducto de España', 'rien-de-fiable'],
    ['nom en mots courts', 'LA VIE EN ROSE\nAOP Bandol\n2019 75 cl', 'hors-referentiel'],
    ['texte court en fragments (moins de 8 mots)', 'Mas de la Dame', 'hors-referentiel'],
  ])('un texte lisible garde sa décision : %s', (_cas, text, code) => {
    expect(isNoisyReading(text)).toBe(false);
    expect(decideText(text).decision.code).toBe(code);
  });

  it('un vin du référentiel lu dans une lecture bruitée reste proposé ou confirmé', () => {
    const result = decideText(`${NOISY_READING}\nCHATEAU LAFITE ROTHSCHILD\nPAUILLAC`);
    expect(result.decision).toMatchObject({ outcome: 'confirmer', code: 'cuvee-exacte' });
    expect(result.wine?.wineId).toBe('chateau-lafite-rothschild');
  });

  it('la fiche du code-barres prime sur un texte bruité', () => {
    const result = identifyWine(input({ text: NOISY_READING, producerLine: 'Domaine Exemple', barcode: '3760000000000', product: { name: 'Cuvée Exemple', brand: 'Domaine Exemple' } }));
    expect(result.decision.code).toBe('hors-referentiel');
  });
});
