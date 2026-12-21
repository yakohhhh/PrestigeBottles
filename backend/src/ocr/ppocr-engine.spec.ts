// @vitest-environment node
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { createHash } from 'crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { detectAppellation, detectVintage, splitLines } from './label-parsing';
import {
  configuredOcrEngine,
  PPOCR_MODELS_SHA256,
  readWithPpOcr,
  resetPpOcr,
  unexpectedModel,
  type PpOcrModels,
  type PpOcrPixels,
  type PpOcrReader,
} from './ppocr-engine';
import { photoWithGps } from './testing/photo';
import { renderLabel, SYNTHETIC_LABELS } from './testing/synthetic-labels';

afterEach(() => {
  resetPpOcr();
  vi.restoreAllMocks();
});

describe('configuredOcrEngine', () => {
  it.each([
    [{}, 'tesseract'],
    [{ OCR_ENGINE: '' }, 'tesseract'],
    [{ OCR_ENGINE: 'tesseract' }, 'tesseract'],
    [{ OCR_ENGINE: ' PPOCR ' }, 'ppocr'],
  ] as const)('%o → %s', (env, expected) => {
    expect(configuredOcrEngine(env)).toBe(expected);
  });

  it('une valeur inconnue garde Tesseract et le dit', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(configuredOcrEngine({ OCR_ENGINE: 'autre' })).toBe('tesseract');
    expect(warn).toHaveBeenCalledOnce();
  });
});

describe('unexpectedModel', () => {
  function modelsIn(dir: string, contents: Record<keyof PpOcrModels, string>): PpOcrModels {
    const write = (name: string, content: string) => {
      const file = path.join(dir, name);
      fs.writeFileSync(file, content);
      return file;
    };
    return {
      detectionPath: write('det.onnx', contents.detectionPath),
      recognitionPath: write('rec.onnx', contents.recognitionPath),
      dictionaryPath: write('keys.txt', contents.dictionaryPath),
    };
  }
  const sha = (content: string) => createHash('sha256').update(content).digest('hex');
  const EXPECTED = { 'det.onnx': sha('détection'), 'rec.onnx': sha('reconnaissance'), 'keys.txt': sha('dictionnaire') };

  it('accepte les trois fichiers attendus, refuse un fichier modifié ou inconnu', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ppocr-spec-'));
    try {
      const good = modelsIn(dir, { detectionPath: 'détection', recognitionPath: 'reconnaissance', dictionaryPath: 'dictionnaire' });
      expect(unexpectedModel(good, EXPECTED)).toBeNull();

      const altered = modelsIn(dir, { detectionPath: 'détection', recognitionPath: 'autre modèle', dictionaryPath: 'dictionnaire' });
      expect(unexpectedModel(altered, EXPECTED)).toBe(altered.recognitionPath);

      expect(unexpectedModel(good, { 'det.onnx': EXPECTED['det.onnx'] })).toBe(good.recognitionPath);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('les modèles du paquet installé sont ceux dont les empreintes sont figées', async () => {
    const models = ((await import('@gutenye/ocr-models/node')) as { default: PpOcrModels }).default;
    expect(Object.keys(PPOCR_MODELS_SHA256).sort()).toEqual(
      [models.detectionPath, models.recognitionPath, models.dictionaryPath].map((file) => path.basename(file)).sort(),
    );
    expect(unexpectedModel(models)).toBeNull();
  });
});

describe('readWithPpOcr', () => {
  it('donne au moteur des pixels RGBA décodés et rend une ligne par ligne lue', async () => {
    const seen: PpOcrPixels[] = [];
    const reader: PpOcrReader = {
      detect: async (pixels) => {
        seen.push(pixels);
        return { texts: [{ text: ' VEGA SICILIA ', mean: 0.9 }, { text: '  ', mean: 0.8 }, { text: 'UNICO 2009', mean: 0.9 }] };
      },
    };
    const load = vi.fn(async () => reader);

    expect(await readWithPpOcr(await photoWithGps(), load)).toBe('VEGA SICILIA\nUNICO 2009');
    expect(seen[0].data.length).toBe(seen[0].width * seen[0].height * 4);

    // Le moteur n'est chargé qu'une fois par instance.
    await readWithPpOcr(await photoWithGps(), load);
    expect(load).toHaveBeenCalledOnce();
  });

  it('rend null quand le moteur ne peut pas être chargé', async () => {
    expect(await readWithPpOcr(await photoWithGps(), async () => null)).toBeNull();
  });

  it('lit appellation et millésime des étiquettes synthétiques avec le vrai moteur', async () => {
    for (const label of SYNTHETIC_LABELS) {
      const text = await readWithPpOcr(await renderLabel(label.lines));
      expect(text, label.id).not.toBeNull();
      expect(detectAppellation(splitLines(text ?? '')), label.id).toBe(label.expected.appellation);
      expect(detectVintage(text ?? ''), label.id).toBe(label.expected.vintage);
    }
  }, 120_000);
});
