import axios from 'axios';
import sharp from 'sharp';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { REFERENTIEL_WINES } from '../market-data/referentiel.data';
import { slugify } from '../market-data/normalize';
import type { OpenFoodFactsClient } from '../market-data/connectors/open-food-facts';
import { decodeBarcode } from './barcode';
import type { LocalBarcodeIndex } from './barcode-index';
import { configuredOllamaModel, OcrService } from './ocr.service';
import { readWithPpOcr } from './ppocr-engine';
import { SPANISH_VOCABULARY_VERSION } from './spanish-vocabulary';
import { containsExifTrace, photoWithGps } from './testing/photo';
import { ocrWithText, stubMarket } from './testing/ocr-stubs';

// Lecture du code-barres simulée : les tests choisissent le code « lu ».
vi.mock('./barcode', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./barcode')>()),
  decodeBarcode: vi.fn(async () => null),
}));

// Lecture PP-OCR simulée : aucun modèle chargé (ppocr-engine.spec.ts couvre le vrai moteur).
vi.mock('./ppocr-engine', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./ppocr-engine')>()),
  readWithPpOcr: vi.fn(async () => null),
}));

const ENV_KEYS = ['OLLAMA_URL', 'OLLAMA_SCAN_MODEL', 'OLLAMA_MODEL', 'VERCEL', 'OCR_ENGINE'] as const;
let savedEnv: Record<string, string | undefined>;

beforeEach(() => {
  savedEnv = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));
  for (const key of ENV_KEYS) delete process.env[key];
});

afterEach(() => {
  for (const key of ENV_KEYS) {
    if (savedEnv[key] === undefined) delete process.env[key];
    else process.env[key] = savedEnv[key];
  }
  vi.restoreAllMocks();
  vi.mocked(decodeBarcode).mockReset().mockResolvedValue(null);
  vi.mocked(readWithPpOcr).mockReset().mockResolvedValue(null);
});

/** Aucun appel réseau : tout appel Ollama passe par ce faux `axios.post`. */
function mockOllama(responses: string[]) {
  const queue = [...responses];
  return vi.spyOn(axios, 'post').mockImplementation(async () => ({ data: { response: queue.shift() ?? '' } }));
}

describe('configuredOllamaModel (#208)', () => {
  it('ne retient aucun modèle par défaut', () => {
    expect(configuredOllamaModel({})).toBeNull();
    expect(configuredOllamaModel({ OLLAMA_URL: 'http://ollama.test' })).toBeNull();
    expect(configuredOllamaModel({ OLLAMA_SCAN_MODEL: '  ' })).toBeNull();
  });

  it.each([
    [{ OLLAMA_SCAN_MODEL: 'modele-scan', OLLAMA_MODEL: 'modele-general' }, 'modele-scan'],
    [{ OLLAMA_MODEL: 'modele-general' }, 'modele-general'],
  ])('%o → %s', (env, expected) => {
    expect(configuredOllamaModel(env)).toBe(expected);
  });
});

describe('OcrService — moteur et Ollama (#208)', () => {
  it("n'appelle jamais Ollama sans modèle explicite, même avec OLLAMA_URL", async () => {
    process.env.OLLAMA_URL = 'http://ollama.test';
    const post = mockOllama([]);
    const { market } = stubMarket();
    const result = await ocrWithText(market, 'BODEGAS MUGA\nRioja\nCosecha 2015').scanLabel(await photoWithGps());
    expect(post).not.toHaveBeenCalled();
    expect(result.scanData.engine).toBe('tesseract');
  });

  it('indique le modèle Ollama dans `engine` et lui envoie une image sans EXIF ni GPS', async () => {
    process.env.OLLAMA_URL = 'http://ollama.test';
    process.env.OLLAMA_SCAN_MODEL = 'modele-test';
    const post = mockOllama(['BODEGAS MUGA\nRioja\nCOSECHA 2015', '{"detectedDomain":"Bodegas Muga","detectedVintage":2015}']);
    const { market } = stubMarket();
    const service = ocrWithText(market, 'jamais utilisé');
    const result = await service.scanLabel(await photoWithGps(320, 200));

    expect(result.scanData.engine).toBe('ollama:modele-test');
    expect(post).toHaveBeenCalledTimes(2);
    const [url, body] = post.mock.calls[0] as [string, { model: string; images: string[] }];
    expect(url).toBe('http://ollama.test/api/generate');
    expect(body.model).toBe('modele-test');
    const sent = Buffer.from(body.images[0], 'base64');
    const metadata = await sharp(sent).metadata();
    expect(metadata.exif).toBeUndefined();
    expect(metadata.orientation).toBeUndefined();
    expect(containsExifTrace(sent)).toBe(false);
    // Orientation appliquée avant l'envoi : 320 × 200 tourné de 90°.
    expect([metadata.width, metadata.height]).toEqual([200, 320]);
    for (const [, payload] of post.mock.calls as [string, { model: string }][]) expect(payload.model).toBe('modele-test');
  });

  it('retombe sur Tesseract si Ollama échoue', async () => {
    process.env.OLLAMA_URL = 'http://ollama.test';
    process.env.OLLAMA_MODEL = 'modele-general';
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(axios, 'post').mockRejectedValue(new Error('connexion refusée'));
    const { market } = stubMarket();
    const result = await ocrWithText(market, 'CLOS MOGADOR\nPriorat').scanLabel(await photoWithGps());
    expect(result.scanData.engine).toBe('tesseract');
    expect(result.scanData.detectedAppellation).toBe('Priorat');
  });

  it("n'appelle pas Ollama sur Vercel sans URL configurée", async () => {
    process.env.VERCEL = '1';
    process.env.OLLAMA_SCAN_MODEL = 'modele-test';
    const post = mockOllama([]);
    const { market } = stubMarket();
    await ocrWithText(market, 'Rioja').scanLabel(await photoWithGps());
    expect(post).not.toHaveBeenCalled();
  });

  it("ne lance pas PP-OCR sans OCR_ENGINE=ppocr", async () => {
    const { market } = stubMarket();
    const result = await ocrWithText(market, 'CLOS MOGADOR\nPriorat').scanLabel(await photoWithGps());
    expect(readWithPpOcr).not.toHaveBeenCalled();
    expect(result.scanData.engine).toBe('tesseract');
  });

  it('OCR_ENGINE=ppocr : le texte lu par PP-OCR sert à la décision, `engine` vaut ppocr', async () => {
    process.env.OCR_ENGINE = 'ppocr';
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.mocked(readWithPpOcr).mockResolvedValue('CLOS MOGADOR\nPRIORAT\n2015');
    const { market } = stubMarket();
    const result = await ocrWithText(market, 'texte Tesseract ignoré').scanLabel(await photoWithGps());
    expect(result.scanData.engine).toBe('ppocr');
    expect(result.scanData.detectedAppellation).toBe('Priorat');
    expect(result.scanData.rawText).toBe('CLOS MOGADOR\nPRIORAT\n2015');
  });

  it.each([
    ['indisponible', () => vi.mocked(readWithPpOcr).mockResolvedValue(null)],
    ['en échec', () => vi.mocked(readWithPpOcr).mockRejectedValue(new Error('session ONNX'))],
  ])('OCR_ENGINE=ppocr, moteur %s : repli sur Tesseract', async (_cas, arrange) => {
    process.env.OCR_ENGINE = 'ppocr';
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    arrange();
    const { market } = stubMarket();
    const result = await ocrWithText(market, 'CLOS MOGADOR\nPriorat').scanLabel(await photoWithGps());
    expect(result.scanData.engine).toBe('tesseract');
    expect(result.scanData.detectedAppellation).toBe('Priorat');
  });

  it('engine vaut null quand aucun moteur ne peut lire (modèles absents)', async () => {
    const { market } = stubMarket();
    const result = await ocrWithText(market, null).scanLabel(await photoWithGps());
    expect(result.scanData.engine).toBeNull();
    expect(result.scanData.rawText).toBe('');
  });

  it('refuse un fichier qui n’est pas une image', async () => {
    const { market } = stubMarket();
    await expect(ocrWithText(market, '').scanLabel(Buffer.from('texte'))).rejects.toThrow(/Image illisible/);
  });

  it('lit Tesseract sur l’image normalisée (sans EXIF)', async () => {
    const { market } = stubMarket();
    const service = new OcrService(market);
    const read = vi.spyOn(service as unknown as { readWithTesseract: (image: Buffer) => Promise<string | null> }, 'readWithTesseract')
      .mockResolvedValue('Rioja');
    await service.scanLabel(await photoWithGps());
    const image = read.mock.calls[0][0];
    expect((await sharp(image).metadata()).exif).toBeUndefined();
    expect(containsExifTrace(image)).toBe(false);
  });
});

describe('OcrService — étiquettes espagnoles (#208)', () => {
  it('lit une contre-étiquette espagnole complète (magnum)', async () => {
    const { market, estimate } = stubMarket(100);
    const text = [
      'CONTIENE SULFITOS',
      'BODEGAS Y VIÑEDOS ALIÓN',
      'FUNDADA EN 1970',
      'ALIÓN',
      'RIBERA DEL DUERO',
      'Denominación de Origen',
      'COSECHA 2015',
      'Embotellado en la propiedad',
      '1,5 L · 14,5% vol',
    ].join('\n');
    const { scanData, valuation } = await ocrWithText(market, text).scanLabel(await photoWithGps());

    expect(scanData).toMatchObject({
      detectedDomain: 'Alión',
      wineId: 'alion',
      producer: 'Bodegas y Viñedos Alión',
      detectedVintage: 2015,
      detectedAppellation: 'Ribera del Duero',
      detectedRegion: 'RiberaDelDuero',
      originLevel: 'DO',
      agingMention: null,
      vintageRequired: false,
      format: { format: 'magnum', volumeMl: 1500, source: 'etiquette' },
      vocabularyVersion: SPANISH_VOCABULARY_VERSION,
    });
    expect(scanData.decision?.outcome).toBe('confirmer');
    // Cote cherchée par le nom canonique du vin identifié, pas par le producteur.
    expect(estimate).toHaveBeenCalledWith(expect.objectContaining({ nom: 'Alión', millesime: '2015' }));
    // Le moteur renvoie la cote d'une 75 cl : le magnum vaut deux fois plus.
    expect(valuation).toMatchObject({ basis: 'ventes-comparables', estimatedMid: 200, format: 'magnum', formatFactor: 2, formatAssumed: false, wineId: 'alion' });
  });

  it('ne prend jamais « Contiene Sulfitos » pour le domaine', async () => {
    const { market } = stubMarket();
    const { scanData } = await ocrWithText(market, 'CONTIENE SULFITOS\nRIOJA\nGRAN RESERVA\nCOSECHA 2012').scanLabel(await photoWithGps());
    expect(scanData.detectedDomain.toLowerCase()).not.toContain('sulfitos');
    expect(scanData.detectedAppellation).toBe('Rioja');
    // Vin non identifié : région de l'appellation lue (#197), plus « Autre ».
    expect(scanData.detectedRegion).toBe('Rioja');
    expect(scanData.originLevel).toBe('DOCa');
    expect(scanData.agingMention).toBe('Gran Reserva');
    expect(scanData.detectedVintage).toBe(2012);
  });

  it('mention de vieillissement sans millésime : millésime vide, jamais NV, aucune cote', async () => {
    const { market, estimate } = stubMarket(100);
    const { scanData, valuation } = await ocrWithText(market, 'MUGA PRADO ENEA\nRioja\nGRAN RESERVA').scanLabel(await photoWithGps());
    expect(scanData.decision?.outcome).toBe('confirmer');
    expect(scanData.detectedVintage).toBeNull();
    expect(scanData.vintageRequired).toBe(true);
    expect(estimate).not.toHaveBeenCalled();
    expect(valuation).toMatchObject({ estimatedMid: null, pending: true, wineId: 'muga-prado-enea-gran-reserva' });
    expect(valuation.insufficientReason).toContain('Gran Reserva');
    expect(valuation.insufficientReason).not.toMatch(/\bNV\b/);
    expect(valuation.insufficientReasonCode).toEqual({ code: 'scan.millesime-a-saisir', params: { mention: 'Gran Reserva' } });
  });

  it.each(['JOVEN', 'ROBLE'])('mention « %s » sans millésime : pas de millésime imposé, « NV » possible (revue de #225)', async (mention) => {
    const { market, estimate } = stubMarket(100);
    const { scanData, valuation } = await ocrWithText(market, `MUGA PRADO ENEA\nRioja\n${mention}`).scanLabel(await photoWithGps());
    expect(scanData.agingMention?.toUpperCase()).toBe(mention);
    expect(scanData.detectedVintage).toBeNull();
    expect(scanData.vintageRequired).toBe(false);
    expect(estimate).not.toHaveBeenCalled();
    expect(valuation.insufficientReason).toContain('« NV »');
    expect(valuation.insufficientReason).not.toContain('jamais non millésimé');
  });

  it('région d’une DO espagnole hors référentiel : « Autres régions d’Espagne », jamais « Autre » (#197)', async () => {
    const { market } = stubMarket();
    const { scanData } = await ocrWithText(market, 'BODEGAS EJEMPLO\nDenominación de Origen Rueda\nCOSECHA 2022').scanLabel(await photoWithGps());
    expect(scanData.detectedAppellation).toBe('Rueda');
    expect(scanData.detectedRegion).toBe('EspagneAutre');
  });

  it('cote d’une 75 cl signalée comme supposée quand le format n’est pas lu', async () => {
    const { market } = stubMarket(100);
    const { valuation } = await ocrWithText(market, 'CLOS MOGADOR\nPriorat\n2016').scanLabel(await photoWithGps());
    expect(valuation).toMatchObject({ estimatedMid: 100, format: 'bouteille', formatFactor: 1, formatAssumed: true });
  });
});

describe('OcrService — identification sur le référentiel et décision (#209)', () => {
  const SPANISH = REFERENTIEL_WINES.filter((wine) => wine.country === 'ES');

  it.each(SPANISH.map((wine) => [wine.name, wine] as const))('reconnaît « %s » et cherche sa cote par son nom canonique', async (_name, wine) => {
    const { market, estimate } = stubMarket(100);
    const text = ['CONTIENE SULFITOS', wine.name.toUpperCase(), ...(wine.appellation ? [wine.appellation.toUpperCase()] : []), 'COSECHA 2014', 'Producto de España'].join('\n');
    const { scanData, valuation } = await ocrWithText(market, text).scanLabel(await photoWithGps());
    expect(scanData.decision?.outcome).toBe('confirmer');
    expect(scanData.wineId).toBe(slugify(wine.name));
    expect(scanData.detectedDomain).toBe(wine.name);
    expect(estimate).toHaveBeenCalledTimes(1);
    expect(estimate).toHaveBeenCalledWith(expect.objectContaining({ nom: wine.name, millesime: '2014' }));
    expect(valuation.wineId).toBe(slugify(wine.name));
  });

  it('« Vega Sicilia » : 3 cuvées proposées, aucune cote avant le choix', async () => {
    const { market, estimate } = stubMarket(100);
    const { scanData, valuation } = await ocrWithText(market, 'VEGA SICILIA\nRIBERA DEL DUERO\nCOSECHA 2010').scanLabel(await photoWithGps());
    expect(scanData.decision?.outcome).toBe('corriger');
    expect(scanData.wineId).toBeNull();
    expect(scanData.detectedDomain).toBe('Vega Sicilia');
    expect(scanData.candidates?.map((c) => c.name)).toEqual(['Vega Sicilia Único', 'Vega Sicilia Valbuena 5º', 'Vega Sicilia Único Reserva Especial']);
    expect(estimate).not.toHaveBeenCalled();
    expect(valuation).toMatchObject({ pending: true, estimatedLow: null, estimatedMid: null, estimatedHigh: null });
    expect(valuation.insufficientReason).toContain('Choisissez la cuvée');
    expect(valuation.insufficientReasonCode).toEqual({ code: 'scan.cuvee-a-choisir', params: { candidats: 3 } });
  });

  it('cote d’une cuvée choisie, par son identifiant', async () => {
    const { market, estimate } = stubMarket(300);
    const service = ocrWithText(market, '');
    const valuation = await service.quoteWine('vega-sicilia-valbuena-5', '2012', 'magnum');
    expect(estimate).toHaveBeenCalledWith({ nom: 'Vega Sicilia Valbuena 5º', millesime: '2012' });
    expect(valuation).toMatchObject({ wineId: 'vega-sicilia-valbuena-5', estimatedMid: 600, format: 'magnum', formatFactor: 2 });
    expect(await service.quoteWine('vega-sicilia-unico', 'NV')).toMatchObject({ format: 'bouteille', formatAssumed: true });
  });

  it.each([
    ['vin-inconnu', '2012', null, NotFoundException],
    ['vega-sicilia-unico', '12', null, BadRequestException],
    ['vega-sicilia-unico', '2012', 'tonneau', BadRequestException],
  ])('refuse une demande de cote invalide (%s, %s, %s)', async (wineId, millesime, format, error) => {
    const { market } = stubMarket(100);
    await expect(ocrWithText(market, '').quoteWine(wineId, millesime, format)).rejects.toBeInstanceOf(error);
  });

  it('cote d’un vin connu seulement par code-barres (index local)', async () => {
    const { market, estimate } = stubMarket(50);
    const barcodeIndex: LocalBarcodeIndex = {
      lookup: async () => null,
      findWine: async (id) => (id === 'vin-importe' ? { wineId: 'vin-importe', name: 'Vin Importé', producer: 'Producteur' } : null),
    };
    await ocrWithText(market, '', { barcodeIndex }).quoteWine('vin-importe', '2019');
    expect(estimate).toHaveBeenCalledWith({ nom: 'Vin Importé', millesime: '2019' });
  });

  it('code-barres : index local consulté avant Open Food Facts', async () => {
    vi.mocked(decodeBarcode).mockResolvedValue('3760093623957');
    const { market, estimate } = stubMarket(100);
    const lookup = vi.fn(async () => ({ wineId: 'pingus', name: 'Pingus', producer: 'Dominio de Pingus' }));
    const openFoodFacts = { lookupBarcode: vi.fn() } as unknown as OpenFoodFactsClient;
    const { scanData } = await ocrWithText(market, 'COSECHA 2015', { barcodeIndex: { lookup, findWine: async () => null }, openFoodFacts }).scanLabel(await photoWithGps());
    expect(lookup).toHaveBeenCalledWith('3760093623957');
    expect(openFoodFacts.lookupBarcode).not.toHaveBeenCalled();
    expect(scanData).toMatchObject({ wineId: 'pingus', identifiedBy: 'code-barres', barcode: '3760093623957', detectedAppellation: 'Ribera del Duero' });
    expect(scanData.decision).toMatchObject({ outcome: 'confirmer', code: 'code-barres-local' });
    expect(estimate).toHaveBeenCalledWith(expect.objectContaining({ nom: 'Pingus', millesime: '2015' }));
  });

  it('code-barres inconnu localement : Open Food Facts ensuite, sans confirmer seul', async () => {
    vi.mocked(decodeBarcode).mockResolvedValue('8410000000001');
    const { market } = stubMarket();
    const openFoodFacts = {
      lookupBarcode: vi.fn(async () => ({ code: '8410000000001', found: true, name: 'Vino de ejemplo', brand: 'Bodegas Ejemplo', volumeMl: 750, categories: ['en:wines'], isWine: true, isSpirit: false, imageUrl: null, source: 'open-food-facts' })),
    } as unknown as OpenFoodFactsClient;
    const { scanData } = await ocrWithText(market, '', { barcodeIndex: { lookup: async () => null, findWine: async () => null }, openFoodFacts }).scanLabel(await photoWithGps());
    expect(openFoodFacts.lookupBarcode).toHaveBeenCalledWith('8410000000001');
    expect(scanData.format).toEqual({ format: 'bouteille', volumeMl: 750, source: 'code-barres' });
    expect(scanData.decision?.outcome).not.toBe('confirmer');
  });

  it('spiritueux reconnu par code-barres : s’abstenir', async () => {
    vi.mocked(decodeBarcode).mockResolvedValue('5000000000001');
    const { market, estimate } = stubMarket(100);
    const openFoodFacts = {
      lookupBarcode: vi.fn(async () => ({ code: '5000000000001', found: true, name: 'Whisky', brand: 'Distillerie', volumeMl: 700, categories: ['en:whiskies'], isWine: false, isSpirit: true, imageUrl: null, source: 'open-food-facts' })),
    } as unknown as OpenFoodFactsClient;
    const { scanData } = await ocrWithText(market, 'CHATEAU MARGAUX', { openFoodFacts }).scanLabel(await photoWithGps());
    expect(scanData.outOfScope).toBe(true);
    expect(scanData.decision).toMatchObject({ outcome: "s'abstenir", code: 'hors-perimetre' });
    expect(estimate).not.toHaveBeenCalled();
  });

  it('spiritueux lu sur l’étiquette, sans code-barres : s’abstenir, hors périmètre, aucune cote (#255)', async () => {
    const { market, estimate } = stubMarket(100);
    const { scanData, valuation } = await ocrWithText(market, 'COGNAC HENNESSY XO 40% VOL').scanLabel(await photoWithGps());
    expect(scanData.outOfScope).toBe(true);
    expect(scanData.identifiedBy).toBe('etiquette');
    expect(scanData.decision).toMatchObject({ outcome: "s'abstenir", code: 'hors-perimetre' });
    expect(scanData.decision?.reason).toContain('Spiritueux : hors périmètre');
    expect(scanData.wineId).toBeNull();
    expect(estimate).not.toHaveBeenCalled();
    expect(valuation.estimatedMid ?? null).toBeNull();
  });

  it('« Contiene Sulfitos » seul : s’abstenir, rien de pré-rempli, aucune cote', async () => {
    const { market, estimate } = stubMarket(100);
    const { scanData, valuation } = await ocrWithText(market, 'CONTIENE SULFITOS\nProducto de España').scanLabel(await photoWithGps());
    expect(scanData.decision?.outcome).toBe("s'abstenir");
    expect(scanData.detectedDomain).toBe('Domaine Inconnu');
    expect(scanData.confidence).toBe(0);
    expect(estimate).not.toHaveBeenCalled();
    expect(valuation.pending).toBe(true);
    expect(valuation.insufficientReasonCode).toEqual({ code: 'scan.non-identifiee', params: {} });
  });

  it('millésime non lu sur une cuvée confirmée : cote en attente, jamais cherchée en NV', async () => {
    const { market, estimate } = stubMarket(100);
    const { valuation } = await ocrWithText(market, 'CHÂTEAU MARGAUX\nMARGAUX').scanLabel(await photoWithGps());
    expect(estimate).not.toHaveBeenCalled();
    expect(valuation).toMatchObject({ pending: true, wineId: 'chateau-margaux', insufficientReasonCode: { code: 'scan.millesime-a-saisir', params: { mention: null } } });
  });
});
