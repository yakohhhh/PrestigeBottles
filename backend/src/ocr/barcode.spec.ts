import sharp from 'sharp';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ChecksumException, NotFoundException } from '@zxing/library';
import { decodeBarcode, isValidGtin, isZxingNotFoundWarning, withoutZxingNotFoundWarnings, zxingKind } from './barcode';
import { ean13Modules, renderEan13 } from './testing/ean13';

/** Clé de contrôle GS1 ajoutée à 12 chiffres. */
function withCheckDigit(body: string): string {
  const sum = body.split('').reverse().map(Number).reduce((acc, digit, index) => acc + digit * (index % 2 === 0 ? 3 : 1), 0);
  return `${body}${(10 - (sum % 10)) % 10}`;
}

function zxingWarnings(spy: ReturnType<typeof vi.spyOn>): unknown[][] {
  return spy.mock.calls.filter((args: unknown[]) => String(args[0]).includes('MultiFormatReader'));
}

/** Image sans code-barres : dégradé et rayures irrégulières (pas de motif EAN). */
async function noBarcodeImage(): Promise<Buffer> {
  const width = 480;
  const height = 320;
  const pixels = Buffer.alloc(width * height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) pixels[y * width + x] = (x * 7 + y * 13 + ((x * y) % 17) * 9) % 256;
  }
  return sharp(pixels, { raw: { width, height, channels: 1 } }).png().toBuffer();
}

afterEach(() => vi.restoreAllMocks());

/**
 * Décoder une image sans code-barres oblige zxing à essayer toutes les
 * lectures : environ 0,7 s en local, mais plus de 5 s sur les runners GitHub
 * quand toute la suite tourne en parallèle. Délai élargi pour ces cas.
 */
const SLOW_DECODE_TIMEOUT_MS = 30_000;

describe('decodeBarcode — avertissements de @zxing/library 0.23 (#224)', () => {
  it.each([
    ['image blanche', () => sharp({ create: { width: 400, height: 300, channels: 3, background: '#ffffff' } }).png().toBuffer()],
    ['image texturée', noBarcodeImage],
  ])("n'écrit aucun avertissement zxing pour une %s sans code-barres", async (_label, makeImage) => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(await decodeBarcode(await makeImage())).toBeNull();
    expect(zxingWarnings(warn)).toHaveLength(0);
  }, SLOW_DECODE_TIMEOUT_MS);

  it('restaure console.warn après le décodage', async () => {
    const before = console.warn;
    await decodeBarcode(await noBarcodeImage());
    expect(console.warn).toBe(before);
  }, SLOW_DECODE_TIMEOUT_MS);

  it('laisse passer les autres avertissements émis pendant le décodage', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const notFound = new NotFoundException('aucun code');
    withoutZxingNotFoundWarnings(() => {
      console.warn('MultiFormatReader: non-ReaderException from reader:', notFound);
      console.warn('autre journal applicatif');
      console.warn('MultiFormatReader: non-ReaderException from reader:', new TypeError('vraie panne'));
    });
    expect(warn.mock.calls.map((args) => args[0])).toEqual([
      'autre journal applicatif',
      'MultiFormatReader: non-ReaderException from reader:',
    ]);
    expect(warn.mock.calls[1][1]).toBeInstanceOf(TypeError);
  });

  it('restaure console.warn même si le décodage lève une exception', () => {
    const before = console.warn;
    expect(() => withoutZxingNotFoundWarnings(() => { throw new Error('boum'); })).toThrow('boum');
    expect(console.warn).toBe(before);
  });

  it('ne reconnaît que le message précis de zxing', () => {
    const notFound = new NotFoundException();
    expect(isZxingNotFoundWarning(['MultiFormatReader: non-ReaderException from reader:', notFound])).toBe(true);
    expect(isZxingNotFoundWarning(['MultiFormatReader: non-ReaderException from reader:', new ChecksumException()])).toBe(true);
    expect(isZxingNotFoundWarning(['Autre message', notFound])).toBe(false);
    expect(isZxingNotFoundWarning(['MultiFormatReader: non-ReaderException from reader:', new RangeError('x')])).toBe(false);
    expect(isZxingNotFoundWarning(['MultiFormatReader: non-ReaderException from reader:'])).toBe(false);
  });

  it('reconnaît le genre zxing, pas le nom de l’erreur que la minification raccourcit (revue de #225)', () => {
    const minified = new NotFoundException();
    Object.defineProperty(minified, 'name', { value: 'e' });
    expect(zxingKind(minified)).toBe('NotFoundException');
    expect(isZxingNotFoundWarning(['MultiFormatReader: non-ReaderException from reader:', minified])).toBe(true);
    // Une erreur qui porte seulement le nom, sans genre zxing, reste journalisée.
    const impostor = Object.assign(new Error('x'), { name: 'NotFoundException' });
    expect(zxingKind(impostor)).toBeNull();
    expect(isZxingNotFoundWarning(['MultiFormatReader: non-ReaderException from reader:', impostor])).toBe(false);
    expect(zxingKind('NotFoundException')).toBeNull();
  });
});

describe('decodeBarcode — EAN-13 généré depuis la table d’encodage', () => {
  it('produit 95 modules pour un EAN-13', () => {
    expect(ean13Modules('3760093623957')).toHaveLength(95);
    expect(ean13Modules('3760093623957').startsWith('101')).toBe(true);
  });

  it.each([
    '3760093623957',
    withCheckDigit('841234567890'),
    withCheckDigit('400638133393'),
    withCheckDigit('590123412345'),
  ])('décode %s sans avertissement zxing', async (code) => {
    expect(isValidGtin(code)).toBe(true);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(await decodeBarcode(await renderEan13(code))).toBe(code);
    expect(zxingWarnings(warn)).toHaveLength(0);
  });

  it('décode un code-barres photographié de côté (rotation 90°)', async () => {
    const rotated = await sharp(await renderEan13('3760093623957', { moduleWidth: 3 })).rotate(90).png().toBuffer();
    expect(await decodeBarcode(rotated)).toBe('3760093623957');
  });

  it('décode un code-barres posé sur une étiquette plus grande', async () => {
    const barcode = await renderEan13('3760093623957', { moduleWidth: 3, height: 120 });
    const label = await sharp({ create: { width: 900, height: 700, channels: 3, background: '#f4efe6' } })
      .composite([{ input: barcode, left: 420, top: 480 }])
      .jpeg({ quality: 90 })
      .toBuffer();
    expect(await decodeBarcode(label)).toBe('3760093623957');
  });
});
