import axios from 'axios';
import sharp from 'sharp';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { configuredOllamaModel, OcrService } from './ocr.service';
import { SPANISH_VOCABULARY_VERSION } from './spanish-vocabulary';
import { containsExifTrace, photoWithGps } from './testing/photo';
import { ocrWithText, stubMarket } from './testing/ocr-stubs';

const ENV_KEYS = ['OLLAMA_URL', 'OLLAMA_SCAN_MODEL', 'OLLAMA_MODEL', 'VERCEL'] as const;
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
  it('lit une contre-étiquette espagnole complète', async () => {
    const { market, estimate } = stubMarket(100);
    const text = [
      'CONTIENE SULFITOS',
      'BODEGAS Y VIÑEDOS EJEMPLO',
      'FUNDADA EN 1970',
      'RIBERA DEL DUERO',
      'Denominación de Origen',
      'COSECHA 2015',
      'Embotellado en la propiedad',
      '1,5 L · 14,5% vol',
    ].join('\n');
    const { scanData, valuation } = await ocrWithText(market, text).scanLabel(await photoWithGps());

    expect(scanData).toMatchObject({
      detectedDomain: 'Bodegas y Viñedos Ejemplo',
      detectedVintage: 2015,
      detectedAppellation: 'Ribera del Duero',
      originLevel: 'DO',
      agingMention: null,
      vintageRequired: false,
      format: { format: 'magnum', volumeMl: 1500, source: 'etiquette' },
      vocabularyVersion: SPANISH_VOCABULARY_VERSION,
    });
    expect(estimate).toHaveBeenCalledWith(expect.objectContaining({ millesime: '2015' }));
    // Le moteur renvoie la cote d'une 75 cl : le magnum vaut deux fois plus.
    expect(valuation).toMatchObject({ basis: 'ventes-comparables', estimatedMid: 200, format: 'magnum', formatFactor: 2, formatAssumed: false });
  });

  it('ne prend jamais « Contiene Sulfitos » pour le domaine', async () => {
    const { market } = stubMarket();
    const { scanData } = await ocrWithText(market, 'CONTIENE SULFITOS\nRIOJA\nGRAN RESERVA\nCOSECHA 2012').scanLabel(await photoWithGps());
    expect(scanData.detectedDomain.toLowerCase()).not.toContain('sulfitos');
    expect(scanData.detectedAppellation).toBe('Rioja');
    expect(scanData.originLevel).toBe('DOCa');
    expect(scanData.agingMention).toBe('Gran Reserva');
    expect(scanData.detectedVintage).toBe(2012);
  });

  it('mention de vieillissement sans millésime : millésime vide, jamais NV, aucune cote', async () => {
    const { market, estimate } = stubMarket(100);
    const { scanData, valuation } = await ocrWithText(market, 'BODEGAS EJEMPLO\nRioja\nGRAN RESERVA').scanLabel(await photoWithGps());
    expect(scanData.detectedVintage).toBeNull();
    expect(scanData.vintageRequired).toBe(true);
    expect(estimate).not.toHaveBeenCalled();
    expect(valuation.estimatedMid).toBeNull();
    expect(valuation.insufficientReason).toContain('Gran Reserva');
  });

  it('cote d’une 75 cl signalée comme supposée quand le format n’est pas lu', async () => {
    const { market } = stubMarket(100);
    const { valuation } = await ocrWithText(market, 'CLOS MOGADOR\nPriorat\n2016').scanLabel(await photoWithGps());
    expect(valuation).toMatchObject({ estimatedMid: 100, format: 'bouteille', formatFactor: 1, formatAssumed: true });
  });
});
