import sharp from 'sharp';

/** Plus grand côté conservé : au-delà, l'OCR et le code-barres n'y gagnent rien. */
export const MAX_SCAN_DIMENSION = 3000;

/** Pixels acceptés en entrée (40 Mpx, même borne que la route embarquée). */
const MAX_INPUT_PIXELS = 40_000_000;

/**
 * Normalisation d'une photo dès sa réception, avant tout OCR, lecture de
 * code-barres ou appel Ollama (#208) : orientation EXIF appliquée aux pixels,
 * puis réencodage JPEG sans AUCUNE métadonnée (EXIF dont GPS, XMP, IPTC,
 * profil ICC converti en sRGB). sharp retire les métadonnées par défaut :
 * ni `withMetadata` ni `keepExif` ne doivent être ajoutés ici.
 */
export async function normalizeScanImage(input: Buffer): Promise<Buffer> {
  return sharp(input, { limitInputPixels: MAX_INPUT_PIXELS, failOn: 'error' })
    .rotate()
    .resize({ width: MAX_SCAN_DIMENSION, height: MAX_SCAN_DIMENSION, fit: 'inside', withoutEnlargement: true })
    .flatten({ background: '#ffffff' })
    .jpeg({ quality: 92, chromaSubsampling: '4:4:4' })
    .toBuffer();
}
