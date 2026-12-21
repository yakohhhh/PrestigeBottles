import { createHash } from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import sharp from 'sharp';

/**
 * Lecture d'étiquette par PP-OCRv4 (détection puis reconnaissance, modèles
 * ONNX exécutés par onnxruntime dans notre propre fonction : la photo ne
 * quitte pas notre infrastructure). Paquet `@gutenye/ocr-node`, modèles
 * livrés par `@gutenye/ocr-models` (versions figées par le fichier de
 * verrouillage).
 *
 * Activé par `OCR_ENGINE=ppocr` ; sans cette variable, Tesseract reste le
 * moteur (docs/scan.md). Essai du 2026-12-21 sur photos réelles :
 * docs/mesures/scan-essai-moteurs-2026-12-21.md.
 */
export type OcrEngineName = 'ppocr' | 'tesseract';

type Env = Record<string, string | undefined>;

/** Moteur de lecture configuré ; une valeur inconnue retombe sur Tesseract en le disant. */
export function configuredOcrEngine(env: Env = process.env): OcrEngineName {
  const raw = env.OCR_ENGINE?.trim().toLowerCase();
  if (raw === 'ppocr') return 'ppocr';
  if (raw && raw !== 'tesseract') console.warn(`⚠️ OCR_ENGINE invalide (« ${raw} ») : moteur Tesseract`);
  return 'tesseract';
}

/**
 * Empreintes SHA-256 des fichiers de `@gutenye/ocr-models` 1.4.2, relevées
 * le 2026-12-21 sur le paquet npm installé : ce sont les modèles de l'essai.
 * Elles garantissent que le fichier chargé est celui qui a été mesuré, pas
 * sa provenance au-delà du paquet. Un fichier différent est refusé.
 */
export const PPOCR_MODELS_SHA256: Readonly<Record<string, string>> = {
  'ch_PP-OCRv4_det_infer.onnx': '30a86f5731181461d08021402766601e4302a9b9b9666be8aff402696339cdff',
  'ch_PP-OCRv4_rec_infer.onnx': '06b3e6af6c59a1ba5d53790ed8c2e4b2de389870b6cf5a97f349f3412cb269c0',
  'ppocr_keys_v1.txt': '28b2362ad4ab2dc38769aa72feb535e3a9ddb3fd2a7585a05920e6393b1dc7f7',
};

export interface PpOcrModels {
  detectionPath: string;
  recognitionPath: string;
  dictionaryPath: string;
}

/** Fichier dont l'empreinte n'est pas celle attendue, ou null si les trois sont bons. */
export function unexpectedModel(models: PpOcrModels, expected: Readonly<Record<string, string>> = PPOCR_MODELS_SHA256): string | null {
  for (const file of [models.detectionPath, models.recognitionPath, models.dictionaryPath]) {
    const wanted = expected[path.basename(file)];
    if (!wanted || createHash('sha256').update(fs.readFileSync(file)).digest('hex') !== wanted) return file;
  }
  return null;
}

interface PpOcrLine {
  text: string;
  mean: number;
}
/** Pixels RGBA décodés : la forme que le moteur attend quand on ne lui donne pas un chemin. */
export interface PpOcrPixels {
  data: Buffer;
  width: number;
  height: number;
}
export interface PpOcrReader {
  detect(image: PpOcrPixels): Promise<{ texts: PpOcrLine[] }>;
}

/** Chargement du moteur (modules ESM, sessions ONNX) : une fois par instance. */
async function loadReader(): Promise<PpOcrReader | null> {
  try {
    const models = ((await import('@gutenye/ocr-models/node')) as { default: PpOcrModels }).default;
    const refused = unexpectedModel(models);
    if (refused) {
      console.error(`❌ PP-OCR indisponible : ${refused} n'a pas l'empreinte attendue, modèle refusé.`);
      return null;
    }
    const { default: Ocr } = await import('@gutenye/ocr-node');
    return (await Ocr.create({ models })) as unknown as PpOcrReader;
  } catch (error) {
    console.error(`❌ PP-OCR indisponible : ${error instanceof Error ? error.message : String(error)}`);
    return null;
  }
}

let reader: Promise<PpOcrReader | null> | null = null;

/** Oublie le moteur chargé (tests). */
export function resetPpOcr(): void {
  reader = null;
}

/**
 * Texte lu, une ligne détectée par ligne, de haut en bas ; les lignes peu
 * sûres (confiance moyenne sous 0,5) sont déjà écartées par le moteur. Null
 * si le moteur ne peut pas être chargé : l'appelant se replie sur Tesseract.
 */
export async function readWithPpOcr(image: Buffer, load: () => Promise<PpOcrReader | null> = loadReader): Promise<string | null> {
  reader ??= load();
  const ocr = await reader;
  if (!ocr) return null;
  // Le moteur ne lit qu'un chemin de fichier ou des pixels bruts : on décode
  // ici, en mémoire, pour ne rien écrire sur disque.
  const { data, info } = await sharp(image).ensureAlpha(1).raw().toBuffer({ resolveWithObject: true });
  const { texts } = await ocr.detect({ data, width: info.width, height: info.height });
  return texts
    .map((line) => line.text.trim())
    .filter(Boolean)
    .join('\n');
}
