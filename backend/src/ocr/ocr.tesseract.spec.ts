import * as os from 'os';
import * as path from 'path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createWorker } from 'tesseract.js';
import { OcrService } from './ocr.service';
import { prepareTessdata } from './tessdata-integrity';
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

// Vérification des modèles simulée : aucun téléchargement en test (tessdata-integrity.spec.ts la couvre).
vi.mock('./tessdata-integrity', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./tessdata-integrity')>()),
  prepareTessdata: vi.fn(),
}));

const PRODUCTION_URL = 'https://tessdata.projectnaptha.com/4.0.0';
const VERIFIED_DIR = path.join(os.tmpdir(), 'prestige-bottles-tessdata-4.0.0');

afterEach(() => {
  vi.unstubAllEnvs();
  vi.mocked(createWorker).mockClear();
  vi.mocked(prepareTessdata).mockReset();
});

/** Lecture Tesseract seule (méthode protégée du service). */
async function readWithTesseract(): Promise<string | null> {
  const service = new OcrService(stubMarket().market) as unknown as { readWithTesseract(image: Buffer): Promise<string | null> };
  return service.readWithTesseract(await photoWithGps());
}

describe('OcrService : modèles Tesseract en production (revue de #225, bloquant 3)', () => {
  function production() {
    vi.stubEnv('VERCEL', '1');
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('TESSDATA_PATH', PRODUCTION_URL);
    vi.stubEnv('OCR_LANGS', '');
    vi.spyOn(console, 'log').mockImplementation(() => {});
  }

  it('TESSDATA_PATH URL sur Vercel : Tesseract ne lit que le dossier des modèles vérifiés, jamais l’URL', async () => {
    production();
    vi.mocked(prepareTessdata).mockResolvedValue({ available: 'oui', langPath: VERIFIED_DIR, cachePath: VERIFIED_DIR, gzip: false });

    expect(await readWithTesseract()).toBe('VEGA SICILIA');
    expect(prepareTessdata).toHaveBeenCalledWith(['spa', 'fra', 'eng'], expect.objectContaining({ langPath: PRODUCTION_URL, cachePath: os.tmpdir() }));
    expect(createWorker).toHaveBeenCalledWith('spa+fra+eng', 1, expect.objectContaining({ langPath: VERIFIED_DIR, cachePath: VERIFIED_DIR, gzip: false }));
    // Le cas « aucune source en production » (aucun téléchargement silencieux) : tesseract-config.spec.ts.
  });

  it('modèle refusé (empreinte différente) : aucune lecture, Tesseract n’est pas lancé', async () => {
    production();
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(prepareTessdata).mockResolvedValue({ available: 'non', reason: 'empreinte différente ; modèle refusé.' });

    expect(await readWithTesseract()).toBeNull();
    expect(createWorker).not.toHaveBeenCalled();
    expect(error).toHaveBeenCalledWith(expect.stringContaining('modèle refusé'));
  });
});
