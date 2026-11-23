import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

/**
 * Langues et modèles Tesseract (#208). `OCR_LANGS` choisit les langues
 * (défaut `spa+fra+eng` : étiquettes espagnoles, françaises et mentions
 * anglaises). Les modèles `<langue>.traineddata` ne sont pas versionnés
 * (docs/repository.md) : ils sont lus dans `TESSDATA_PATH` (dossier ou URL,
 * choix explicite), sinon dans un dossier local (`backend/`, répertoire
 * courant). Hors production seulement, ils sont téléchargés depuis le CDN
 * tesseract.js. En production sans source explicite, aucun téléchargement
 * silencieux au démarrage à froid : Tesseract est indisponible et le scan
 * s'abstient en le disant.
 *
 * Production (Vercel, revue de #225) : `TESSDATA_PATH=https://tessdata.projectnaptha.com/4.0.0`
 * (modèles spa, fra, eng). Quand la source est une URL, les modèles
 * décompressés sont mis en cache dans `os.tmpdir()` (`/tmp`, seul dossier
 * inscriptible sur Vercel) : téléchargés une fois par instance, pas à chaque
 * scan (sans `cachePath`, tesseract.js écrirait dans le répertoire courant,
 * en lecture seule, et retéléchargerait à chaque worker).
 */

export const DEFAULT_OCR_LANGS = 'spa+fra+eng';

/** Source distante documentée par tesseract.js (modèles 4.0.0). */
export const REMOTE_TESSDATA = 'https://tessdata.projectnaptha.com/4.0.0';

type Env = Record<string, string | undefined>;

/** Langues Tesseract configurées ; une valeur invalide retombe sur le défaut. */
export function ocrLangs(env: Env = process.env): string[] {
  const raw = env.OCR_LANGS?.trim();
  if (raw && /^[a-z]{3}(?:_[a-z]+)?(?:\+[a-z]{3}(?:_[a-z]+)?)*$/.test(raw)) return [...new Set(raw.split('+'))];
  if (raw) console.warn(`⚠️ OCR_LANGS invalide (« ${raw} ») : langues par défaut ${DEFAULT_OCR_LANGS}`);
  return DEFAULT_OCR_LANGS.split('+');
}

export type TessdataResolution =
  | { available: 'oui'; langPath: string; cachePath?: string; gzip: boolean; source: 'configuree' | 'locale' | 'distante-dev' }
  | { available: 'non'; reason: string };

export interface ResolveOptions {
  env?: Env;
  /** Dossiers où chercher les modèles locaux, dans l'ordre. */
  localDirs?: string[];
  exists?: (file: string) => boolean;
  /** Dossier temporaire inscriptible (défaut : `os.tmpdir()`), cache des modèles distants. */
  tmpdir?: () => string;
}

/** `TESSDATA_PATH` désigne une URL (http ou https) plutôt qu'un dossier. */
export function isRemoteTessdata(value: string): boolean {
  return /^https?:\/\//i.test(value);
}

function isProduction(env: Env): boolean {
  return env.NODE_ENV === 'production' || !!env.VERCEL;
}

/** Dossiers locaux par défaut : `backend/` (sources ou dist) puis le répertoire courant. */
export function defaultLocalDirs(): string[] {
  return [...new Set([path.join(__dirname, '..', '..'), process.cwd(), path.join(process.cwd(), 'backend')])];
}

/** Source des modèles pour `langs`, ou la raison pour laquelle Tesseract est indisponible. */
export function resolveTessdata(langs: string[], options: ResolveOptions = {}): TessdataResolution {
  const env = options.env ?? process.env;
  const exists = options.exists ?? fs.existsSync;
  // tesseract.js lit d'abord `<cachePath>/<langue>.traineddata`, puis
  // `<langPath>/<langue>.traineddata.gz` : un dossier peut mêler les deux.
  const hasModel = (dir: string, lang: string) =>
    exists(path.join(dir, `${lang}.traineddata`)) || exists(path.join(dir, `${lang}.traineddata.gz`));

  const configured = env.TESSDATA_PATH?.trim();
  if (configured) {
    if (isRemoteTessdata(configured)) {
      // URL : `<url>/<langue>.traineddata.gz` téléchargé puis mis en cache, décompressé, dans le dossier temporaire.
      const cachePath = (options.tmpdir ?? os.tmpdir)();
      return { available: 'oui', langPath: configured.replace(/\/+$/, ''), cachePath, gzip: true, source: 'configuree' };
    }
    return { available: 'oui', langPath: configured, cachePath: configured, gzip: true, source: 'configuree' };
  }

  for (const dir of options.localDirs ?? defaultLocalDirs()) {
    // Lecture locale uniquement : aucun téléchargement.
    if (langs.every((lang) => hasModel(dir, lang))) {
      return { available: 'oui', langPath: dir, cachePath: dir, gzip: true, source: 'locale' };
    }
  }

  if (isProduction(env)) {
    return {
      available: 'non',
      reason: `Modèles Tesseract ${langs.join('+')} absents : définir TESSDATA_PATH (dossier ou URL) ou déployer les fichiers .traineddata (docs/repository.md).`,
    };
  }
  return { available: 'oui', langPath: REMOTE_TESSDATA, gzip: true, source: 'distante-dev' };
}
