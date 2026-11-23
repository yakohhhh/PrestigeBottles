import * as os from 'os';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createWorker } from 'tesseract.js';
import { OcrService } from './ocr.service';
import { photoWithGps } from './testing/photo';
import { stubMarket } from './testing/ocr-stubs';

// Worker Tesseract simulé : aucun modèle téléchargé, seules les options de création sont lues.
vi.mock('tesseract.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('tesseract.js')>()),
  createWorker: vi.fn(async () => ({
    setParameters: vi.fn(async () => ({})),
    recognize: vi.fn(async () => ({ data: { text: 'VEGA SICILIA' } })),
    terminate: vi.fn(async () => ({})),
  })),
}));

const PRODUCTION_URL = 'https://tessdata.projectnaptha.com/4.0.0';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.mocked(createWorker).mockClear();
});

/** Lecture Tesseract seule (méthode protégée du service). */
async function readWithTesseract(): Promise<string | null> {
  const service = new OcrService(stubMarket().market) as unknown as { readWithTesseract(image: Buffer): Promise<string | null> };
  return service.readWithTesseract(await photoWithGps());
}

describe('OcrService : modèles Tesseract en production (revue de #225, bloquant 3)', () => {
  it('TESSDATA_PATH URL sur Vercel : modèles lus depuis l’URL, cache dans le dossier temporaire', async () => {
    vi.stubEnv('VERCEL', '1');
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('TESSDATA_PATH', PRODUCTION_URL);
    vi.stubEnv('OCR_LANGS', '');
    vi.spyOn(console, 'log').mockImplementation(() => {});

    expect(await readWithTesseract()).toBe('VEGA SICILIA');
    expect(createWorker).toHaveBeenCalledWith('spa+fra+eng', 1, expect.objectContaining({ langPath: PRODUCTION_URL, cachePath: os.tmpdir(), gzip: true }));
    // Le cas « aucune source en production » (aucun téléchargement silencieux) : tesseract-config.spec.ts.
  });
});
