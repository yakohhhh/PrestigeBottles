// @vitest-environment node
import * as fs from 'fs';
import { afterAll, describe, expect, it } from 'vitest';
import { createWorker } from 'tesseract.js';
import { levenshtein } from '../shared/label-recognition';
import { detectAppellation, detectProducerLine, detectVintage, splitLines } from './label-parsing';
import { renderLabel, SYNTHETIC_LABELS } from './testing/synthetic-labels';

/**
 * Comparaison des langues Tesseract (`OCR_LANGS`) sur le corpus synthétique
 * (#208), une passe Tesseract par étiquette (PSM automatique). Les modèles ne sont pas versionnés et les tests n'utilisent jamais
 * le réseau : ce test ne tourne que si `OCR_CORPUS_TESSDATA` désigne un
 * dossier contenant `eng`, `fra` et `spa` (.traineddata ou .traineddata.gz).
 *
 *   OCR_CORPUS_TESSDATA=/chemin/modeles npx vitest run backend/src/ocr/ocr-langs.corpus.spec.ts
 *
 * Résultats reportés dans docs/scan.md. Corpus de photos réelles : #86.
 */
const TESSDATA = process.env.OCR_CORPUS_TESSDATA?.trim();
const LANG_CONFIGS = ['eng+fra', 'spa+fra+eng'];
const results: { langs: string; cer: number; fields: number; total: number; misses: string[] }[] = [];

function characterErrorRate(expected: string, actual: string): number {
  const clean = (value: string) => value.replace(/\s+/g, ' ').trim();
  return levenshtein(clean(expected), clean(actual)) / Math.max(1, clean(expected).length);
}

describe.skipIf(!TESSDATA || !fs.existsSync(TESSDATA))('corpus synthétique — langues Tesseract', () => {
  afterAll(() => {
    console.table(results.map((r) => ({ OCR_LANGS: r.langs, 'CER moyen': r.cer.toFixed(3), 'champs justes': `${r.fields}/${r.total}`, erreurs: r.misses.join(', ') })));
  });

  it.each(LANG_CONFIGS)('mesure %s', async (langs) => {
    const worker = await createWorker(langs.split('+'), 1, { langPath: TESSDATA, cachePath: TESSDATA, logger: () => {}, errorHandler: () => {} });
    let cerSum = 0;
    let fields = 0;
    const misses: string[] = [];
    try {
      for (const label of SYNTHETIC_LABELS) {
        const image = await renderLabel(label.lines);
        const { data } = await worker.recognize(image);
        cerSum += characterErrorRate(label.lines.join('\n'), data.text);
        const lines = splitLines(data.text);
        const appellation = detectAppellation(lines);
        const checks: [string, unknown, unknown][] = [
          ['appellation', appellation, label.expected.appellation],
          ['producteur', detectProducerLine(lines, appellation), label.expected.producer],
          ['millésime', detectVintage(lines.join('\n')), label.expected.vintage],
        ];
        for (const [field, actual, expected] of checks) {
          if (actual === expected) fields += 1;
          else misses.push(`${label.id}:${field}=${String(actual)}`);
        }
      }
    } finally {
      await worker.terminate();
    }
    results.push({ langs, cer: cerSum / SYNTHETIC_LABELS.length, fields, total: SYNTHETIC_LABELS.length * 3, misses });
    expect(fields).toBeGreaterThan(0);
  }, 600_000);
});
