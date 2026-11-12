import * as path from 'path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_OCR_LANGS, ocrLangs, REMOTE_TESSDATA, resolveTessdata } from './tesseract-config';

afterEach(() => vi.restoreAllMocks());

describe('ocrLangs (OCR_LANGS, #208)', () => {
  it('lit l’espagnol par défaut', () => {
    expect(DEFAULT_OCR_LANGS).toBe('spa+fra+eng');
    expect(ocrLangs({})).toEqual(['spa', 'fra', 'eng']);
  });

  it.each([
    ['eng+fra', ['eng', 'fra']],
    ['spa', ['spa']],
    ['cat+spa+spa', ['cat', 'spa']],
    ['chi_sim+eng', ['chi_sim', 'eng']],
  ])('accepte %s', (value, expected) => {
    expect(ocrLangs({ OCR_LANGS: value })).toEqual(expected);
  });

  it.each(['spa,fra', '../etc', 'es', 'spa+'])('retombe sur le défaut pour une valeur invalide (%s)', (value) => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(ocrLangs({ OCR_LANGS: value })).toEqual(['spa', 'fra', 'eng']);
  });
});

describe('resolveTessdata', () => {
  const langs = ['spa', 'fra', 'eng'];
  const files = (...names: string[]) => (file: string) => names.includes(file);

  it('utilise TESSDATA_PATH explicite (URL)', () => {
    expect(resolveTessdata(langs, { env: { TESSDATA_PATH: REMOTE_TESSDATA, NODE_ENV: 'production' }, localDirs: [], exists: () => false }))
      .toMatchObject({ available: 'oui', langPath: REMOTE_TESSDATA, gzip: true, source: 'configuree' });
  });

  it('utilise TESSDATA_PATH explicite (dossier de .traineddata)', () => {
    const resolution = resolveTessdata(langs, { env: { TESSDATA_PATH: '/modeles' }, localDirs: [], exists: () => false });
    expect(resolution).toMatchObject({ available: 'oui', langPath: '/modeles', cachePath: '/modeles', source: 'configuree' });
  });

  it('préfère les modèles locaux quand toutes les langues sont présentes', () => {
    const exists = files(...langs.map((lang) => path.join('/backend', `${lang}.traineddata`)));
    expect(resolveTessdata(langs, { env: { NODE_ENV: 'production' }, localDirs: ['/vide', '/backend'], exists }))
      .toMatchObject({ available: 'oui', langPath: '/backend', cachePath: '/backend', source: 'locale' });
  });

  it('accepte les modèles compressés', () => {
    const exists = files(...langs.map((lang) => path.join('/m', `${lang}.traineddata.gz`)));
    expect(resolveTessdata(langs, { env: {}, localDirs: ['/m'], exists })).toMatchObject({ langPath: '/m', gzip: true, source: 'locale' });
  });

  it('accepte un dossier qui mêle modèles en cache et compressés', () => {
    const exists = files(path.join('/m', 'eng.traineddata'), path.join('/m', 'fra.traineddata'), path.join('/m', 'spa.traineddata.gz'));
    expect(resolveTessdata(langs, { env: { NODE_ENV: 'production' }, localDirs: ['/m'], exists })).toMatchObject({ available: 'oui', langPath: '/m', cachePath: '/m' });
  });

  it('ignore un dossier où il manque une langue (spa absent)', () => {
    const exists = files(path.join('/backend', 'eng.traineddata'), path.join('/backend', 'fra.traineddata'));
    expect(resolveTessdata(langs, { env: { VERCEL: '1' }, localDirs: ['/backend'], exists })).toMatchObject({ available: 'non' });
  });

  it.each([
    [{ NODE_ENV: 'production' }],
    [{ VERCEL: '1' }],
  ])('ne télécharge jamais en silence en production (%o)', (env) => {
    const resolution = resolveTessdata(langs, { env, localDirs: ['/vide'], exists: () => false });
    expect(resolution.available).toBe('non');
    expect(resolution).toHaveProperty('reason', expect.stringContaining('TESSDATA_PATH'));
  });

  it('télécharge depuis le CDN documenté hors production', () => {
    expect(resolveTessdata(langs, { env: { NODE_ENV: 'development' }, localDirs: ['/vide'], exists: () => false }))
      .toMatchObject({ available: 'oui', langPath: REMOTE_TESSDATA, source: 'distante-dev' });
  });
});
