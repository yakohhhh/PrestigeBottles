import { createHash } from 'crypto';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { gunzipSync } from 'zlib';
import { isRemoteTessdata, TessdataResolution } from './tesseract-config';

/**
 * Intégrité des modèles Tesseract. En production, les modèles viennent d'un
 * hôte tiers (`TESSDATA_PATH=https://tessdata.projectnaptha.com/4.0.0`) :
 * sans contrôle, un fichier altéré ou tronqué sur cet hôte serait chargé tel
 * quel par l'OCR. Chaque modèle téléchargé est donc comparé à l'empreinte du
 * modèle officiel avant d'être utilisé ; Tesseract ne lit ensuite que le
 * dossier vérifié et ne télécharge plus rien lui-même.
 *
 * Empreintes SHA-256 des fichiers `.traineddata` décompressés, relevées le
 * 2026-12-21 sur le dépôt officiel `tesseract-ocr/tessdata`, étiquette
 * `4.0.0` ; les fichiers servis par tessdata.projectnaptha.com/4.0.0 étaient
 * identiques ce jour-là.
 */
export const TESSDATA_SHA256: Readonly<Record<string, string>> = {
  eng: 'daa0c97d651c19fba3b25e81317cd697e9908c8208090c94c3905381c23fc047',
  fra: 'eac01c1d72540d6090facb7b2f42dd0a2ee8fc57c5be1b20548ae668e2761913',
  spa: '0b0fcbb4665189e01ab8019e591f014dd7260460de072543edd4b2cb4ede7c96',
};

/** Bornes de taille : le plus gros modèle suivi (eng) pèse 11 Mo compressé et 23 Mo décompressé. */
const MAX_DOWNLOAD_BYTES = 40 * 1024 * 1024;
const MAX_MODEL_BYTES = 80 * 1024 * 1024;
const DOWNLOAD_TIMEOUT_MS = 30_000;

export type VerifiedTessdata =
  | { available: 'oui'; langPath: string; cachePath?: string; gzip: boolean }
  | { available: 'non'; reason: string };

export interface IntegrityOptions {
  /** Empreintes attendues par langue (défaut : `TESSDATA_SHA256`). */
  expected?: Readonly<Record<string, string>>;
  /** Téléchargement d'un fichier (défaut : `fetch`, délai et taille bornés). */
  download?: (url: string) => Promise<Buffer>;
  /** Dossier des modèles vérifiés (défaut : sous-dossier du dossier temporaire). */
  verifiedDir?: string;
  warn?: (message: string) => void;
}

export function sha256(data: Buffer): string {
  return createHash('sha256').update(data).digest('hex');
}

/** Dossier propre au processus utilisateur, jamais le dossier temporaire partagé lui-même. */
export function defaultVerifiedDir(tmpdir: string = os.tmpdir()): string {
  return path.join(tmpdir, 'prestige-bottles-tessdata-4.0.0');
}

async function fetchBounded(url: string): Promise<Buffer> {
  const response = await fetch(url, { signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS) });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const declared = Number(response.headers.get('content-length') ?? 0);
  if (declared > MAX_DOWNLOAD_BYTES) throw new Error(`fichier de ${declared} octets, plus que la borne de ${MAX_DOWNLOAD_BYTES}`);
  const data = Buffer.from(await response.arrayBuffer());
  if (data.length > MAX_DOWNLOAD_BYTES) throw new Error(`fichier de ${data.length} octets, plus que la borne de ${MAX_DOWNLOAD_BYTES}`);
  return data;
}

/** Fichiers déjà vérifiés par ce processus : chemin → taille et date, pour ne pas recalculer l'empreinte à chaque scan. */
const verified = new Map<string, string>();

function stamp(file: string): string | null {
  try {
    const stat = fs.statSync(file);
    return `${stat.size}:${stat.mtimeMs}`;
  } catch {
    return null;
  }
}

function fileMatches(file: string, expected: string): boolean {
  const current = stamp(file);
  if (current === null) return false;
  if (verified.get(file) === `${current}:${expected}`) return true;
  if (sha256(fs.readFileSync(file)) !== expected) return false;
  verified.set(file, `${current}:${expected}`);
  return true;
}

/** Oublie les vérifications faites (tests). */
export function resetVerifiedTessdata(): void {
  verified.clear();
}

/**
 * Modèles prêts pour `createWorker` : pour une source distante, chaque modèle
 * est téléchargé, décompressé, comparé à son empreinte puis écrit dans le
 * dossier vérifié ; un modèle déjà présent n'est repris que si son empreinte
 * est la bonne. Une langue sans empreinte connue est refusée depuis une URL
 * (elle reste utilisable depuis un dossier local, choix explicite du
 * déploiement). Un dossier local est utilisé tel quel ; un modèle suivi dont
 * l'empreinte diffère y est seulement signalé.
 */
export async function prepareTessdata(langs: string[], resolution: Extract<TessdataResolution, { available: 'oui' }>, options: IntegrityOptions = {}): Promise<VerifiedTessdata> {
  const expected = options.expected ?? TESSDATA_SHA256;
  const warn = options.warn ?? ((message: string) => console.warn(message));

  if (!isRemoteTessdata(resolution.langPath)) {
    for (const lang of langs) {
      const file = path.join(resolution.langPath, `${lang}.traineddata`);
      if (expected[lang] && fs.existsSync(file) && !fileMatches(file, expected[lang])) {
        warn(`⚠️ ${file} : empreinte différente du modèle officiel ${lang} 4.0.0 (modèle local, utilisé tel quel).`);
      }
    }
    return { available: 'oui', langPath: resolution.langPath, cachePath: resolution.cachePath, gzip: resolution.gzip };
  }

  const unknown = langs.filter((lang) => !expected[lang]);
  if (unknown.length > 0) {
    return { available: 'non', reason: `aucune empreinte connue pour ${unknown.join('+')} : ces modèles ne sont pas téléchargés ; les déployer dans un dossier local (TESSDATA_PATH) ou ajouter leur empreinte à TESSDATA_SHA256.` };
  }

  const dir = options.verifiedDir ?? defaultVerifiedDir(resolution.cachePath);
  const download = options.download ?? fetchBounded;
  try {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    for (const lang of langs) {
      const file = path.join(dir, `${lang}.traineddata`);
      if (fileMatches(file, expected[lang])) continue;
      const url = `${resolution.langPath}/${lang}.traineddata.gz`;
      let model: Buffer;
      try {
        model = gunzipSync(await download(url), { maxOutputLength: MAX_MODEL_BYTES });
      } catch (error) {
        return { available: 'non', reason: `téléchargement de ${url} impossible (${error instanceof Error ? error.message : String(error)}).` };
      }
      const actual = sha256(model);
      if (actual !== expected[lang]) {
        return { available: 'non', reason: `${url} : empreinte ${actual} différente de celle du modèle officiel ${lang} 4.0.0 (${expected[lang]}) ; modèle refusé.` };
      }
      // Écriture atomique : un autre scan ne lit jamais un fichier à moitié écrit.
      const partial = `${file}.${process.pid}.${Date.now()}.partiel`;
      fs.writeFileSync(partial, model, { mode: 0o600 });
      fs.renameSync(partial, file);
      const written = stamp(file);
      if (written) verified.set(file, `${written}:${expected[lang]}`);
    }
  } catch (error) {
    return { available: 'non', reason: `dossier des modèles vérifiés inutilisable (${dir}) : ${error instanceof Error ? error.message : String(error)}.` };
  }
  // Tesseract lit `<cachePath>/<langue>.traineddata` avant toute autre source : plus aucun téléchargement de sa part.
  return { available: 'oui', langPath: dir, cachePath: dir, gzip: false };
}
