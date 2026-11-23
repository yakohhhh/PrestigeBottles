import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { MAX_SCAN_DIMENSION, normalizeScanImage } from './scan-image';
import { containsExifTrace, photoWithGps } from './testing/photo';

describe('normalizeScanImage (#208)', () => {
  it('la photo de test porte bien EXIF, orientation et GPS', async () => {
    const photo = await photoWithGps();
    const metadata = await sharp(photo).metadata();
    expect(metadata.orientation).toBe(6);
    expect(metadata.exif).toBeDefined();
    expect(containsExifTrace(photo)).toBe(true);
  });

  it('retire toutes les métadonnées (EXIF, GPS, XMP, IPTC, ICC)', async () => {
    const normalized = await normalizeScanImage(await photoWithGps());
    const metadata = await sharp(normalized).metadata();
    expect(metadata.exif).toBeUndefined();
    expect(metadata.xmp).toBeUndefined();
    expect(metadata.iptc).toBeUndefined();
    expect(metadata.icc).toBeUndefined();
    expect(metadata.orientation).toBeUndefined();
    expect(containsExifTrace(normalized)).toBe(false);
  });

  it("applique l'orientation EXIF aux pixels avant de la retirer", async () => {
    const normalized = await normalizeScanImage(await photoWithGps(320, 200));
    const metadata = await sharp(normalized).metadata();
    expect([metadata.width, metadata.height]).toEqual([200, 320]);
  });

  it.each([
    ['png', (image: sharp.Sharp) => image.png()],
    ['webp', (image: sharp.Sharp) => image.webp()],
    ['jpeg', (image: sharp.Sharp) => image.jpeg()],
  ])('réencode une image %s en JPEG', async (_format, encode) => {
    const input = await encode(sharp({ create: { width: 50, height: 40, channels: 4, background: { r: 10, g: 20, b: 30, alpha: 0.5 } } })).toBuffer();
    const metadata = await sharp(await normalizeScanImage(input)).metadata();
    expect(metadata.format).toBe('jpeg');
    expect(metadata.hasAlpha).toBe(false);
  });

  it('borne la taille sans agrandir les petites images', async () => {
    const large = await sharp({ create: { width: 4000, height: 1000, channels: 3, background: '#ffffff' } }).png().toBuffer();
    const small = await sharp({ create: { width: 300, height: 100, channels: 3, background: '#ffffff' } }).png().toBuffer();
    expect((await sharp(await normalizeScanImage(large)).metadata()).width).toBe(MAX_SCAN_DIMENSION);
    expect((await sharp(await normalizeScanImage(small)).metadata()).width).toBe(300);
  });

  it('rejette un fichier qui n’est pas une image', async () => {
    await expect(normalizeScanImage(Buffer.from('pas une image'))).rejects.toThrow();
  });
});
