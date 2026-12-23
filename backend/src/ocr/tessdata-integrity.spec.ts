import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { gzipSync } from 'zlib';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defaultVerifiedDir, prepareTessdata, resetVerifiedTessdata, sha256, TESSDATA_SHA256 } from './tessdata-integrity';
import { REMOTE_TESSDATA } from './tesseract-config';

const MODEL = Buffer.from('modèle de test, pas un vrai traineddata');
const EXPECTED = { spa: sha256(MODEL), fra: sha256(MODEL) };
const REMOTE = { available: 'oui', langPath: REMOTE_TESSDATA, cachePath: os.tmpdir(), gzip: true, source: 'configuree' } as const;

let dir: string;

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tessdata-test-'));
  resetVerifiedTessdata();
});

afterEach(() => {
  fs.rmSync(dir, { recursive: true, force: true });
});

describe('prepareTessdata : modèles distants vérifiés avant usage', () => {
  it('empreintes suivies : celles des modèles officiels 4.0.0 des langues par défaut', () => {
    expect(Object.keys(TESSDATA_SHA256).sort()).toEqual(['eng', 'fra', 'spa']);
    for (const hash of Object.values(TESSDATA_SHA256)) expect(hash).toMatch(/^[0-9a-f]{64}$/);
  });

  it('télécharge, vérifie, puis ne donne à Tesseract que le dossier vérifié', async () => {
    const download = vi.fn<(url: string) => Promise<Buffer>>(async () => gzipSync(MODEL));
    const result = await prepareTessdata(['spa', 'fra'], REMOTE, { expected: EXPECTED, download, verifiedDir: dir });

    expect(result).toEqual({ available: 'oui', langPath: dir, cachePath: dir, gzip: false });
    expect(download.mock.calls.map(([url]) => url)).toEqual([`${REMOTE_TESSDATA}/spa.traineddata.gz`, `${REMOTE_TESSDATA}/fra.traineddata.gz`]);
    expect(fs.readFileSync(path.join(dir, 'spa.traineddata'))).toEqual(MODEL);
    expect(fs.readdirSync(dir).sort()).toEqual(['fra.traineddata', 'spa.traineddata']);
  });

  it('ne retélécharge pas un modèle déjà vérifié', async () => {
    const download = vi.fn(async () => gzipSync(MODEL));
    await prepareTessdata(['spa'], REMOTE, { expected: EXPECTED, download, verifiedDir: dir });
    await prepareTessdata(['spa'], REMOTE, { expected: EXPECTED, download, verifiedDir: dir });
    resetVerifiedTessdata();
    await prepareTessdata(['spa'], REMOTE, { expected: EXPECTED, download, verifiedDir: dir });

    expect(download).toHaveBeenCalledTimes(1);
  });

  it('refuse un modèle dont l’empreinte diffère, sans rien écrire', async () => {
    const download = vi.fn(async () => gzipSync(Buffer.from('modèle altéré')));
    const result = await prepareTessdata(['spa'], REMOTE, { expected: EXPECTED, download, verifiedDir: dir });

    expect(result).toMatchObject({ available: 'non', reason: expect.stringContaining('modèle refusé') });
    expect(fs.readdirSync(dir)).toEqual([]);
  });

  it('remplace un fichier en cache altéré par le modèle vérifié', async () => {
    fs.writeFileSync(path.join(dir, 'spa.traineddata'), 'fichier déposé par un autre processus');
    const download = vi.fn(async () => gzipSync(MODEL));
    const result = await prepareTessdata(['spa'], REMOTE, { expected: EXPECTED, download, verifiedDir: dir });

    expect(result).toMatchObject({ available: 'oui' });
    expect(download).toHaveBeenCalledTimes(1);
    expect(fs.readFileSync(path.join(dir, 'spa.traineddata'))).toEqual(MODEL);
  });

  it('refuse depuis une URL une langue sans empreinte connue, sans la télécharger', async () => {
    const download = vi.fn(async () => gzipSync(MODEL));
    const result = await prepareTessdata(['spa', 'cat'], REMOTE, { expected: EXPECTED, download, verifiedDir: dir });

    expect(result).toMatchObject({ available: 'non', reason: expect.stringContaining('aucune empreinte connue pour cat') });
    expect(download).not.toHaveBeenCalled();
  });

  it('téléchargement en échec ou fichier qui n’est pas du gzip : indisponible, avec la cause', async () => {
    const failing = await prepareTessdata(['spa'], REMOTE, { expected: EXPECTED, download: async () => Promise.reject(new Error('HTTP 503')), verifiedDir: dir });
    expect(failing).toMatchObject({ available: 'non', reason: expect.stringContaining('HTTP 503') });

    const notGzip = await prepareTessdata(['spa'], REMOTE, { expected: EXPECTED, download: async () => Buffer.from('<html>erreur</html>'), verifiedDir: dir });
    expect(notGzip).toMatchObject({ available: 'non', reason: expect.stringContaining('impossible') });
  });

  it('dossier vérifié par défaut : un sous-dossier du dossier temporaire, pas le dossier temporaire lui-même', () => {
    expect(defaultVerifiedDir('/tmp')).toBe(path.join('/tmp', 'prestige-bottles-tessdata-4.0.0'));
  });
});

describe('prepareTessdata : dossier local', () => {
  const local = () => ({ available: 'oui', langPath: dir, cachePath: dir, gzip: true, source: 'locale' }) as const;

  it('utilise le dossier tel quel, sans téléchargement, langue sans empreinte comprise', async () => {
    const download = vi.fn(async () => gzipSync(MODEL));
    fs.writeFileSync(path.join(dir, 'spa.traineddata'), MODEL);
    const warn = vi.fn();
    const result = await prepareTessdata(['spa', 'cat'], local(), { expected: EXPECTED, download, warn });

    expect(result).toEqual({ available: 'oui', langPath: dir, cachePath: dir, gzip: true });
    expect(download).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
  });

  it('signale un modèle local différent du modèle officiel, sans le refuser', async () => {
    fs.writeFileSync(path.join(dir, 'spa.traineddata'), 'autre modèle');
    const warn = vi.fn();
    const result = await prepareTessdata(['spa'], local(), { expected: EXPECTED, warn });

    expect(result).toMatchObject({ available: 'oui', langPath: dir });
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('empreinte différente'));
  });
});
