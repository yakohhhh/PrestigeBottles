import decodeHeic from 'heic-decode';
import { apiError } from '../common/api-errors';
import sharp from 'sharp';

/** Plus grand côté conservé : au-delà, l'OCR et le code-barres n'y gagnent rien. */
export const MAX_SCAN_DIMENSION = 3000;

/** Pixels acceptés en entrée (40 Mpx, même borne que la route embarquée). */
const MAX_INPUT_PIXELS = 40_000_000;

/** Marques `ftyp` des fichiers HEIF/HEIC (photos iPhone « Haute efficacité »). */
const HEIF_BRANDS = new Set(['heic', 'heix', 'heim', 'heis', 'hevc', 'hevx', 'hevm', 'hevs', 'mif1', 'msf1']);

/** Photo refusée pour une cause à expliquer à l'utilisateur (code d'erreur d'API, #204). */
export class ScanImageError extends Error {
  constructor(readonly code: 'image-heic-illisible' | 'image-trop-grande') {
    super(code);
  }

  toApiError() {
    return this.code === 'image-trop-grande' ? apiError(this.code, { maxMegapixels: MAX_INPUT_PIXELS / 1_000_000 }) : apiError(this.code);
  }
}

/** Conteneur HEIF (HEIC d'iPhone compris), reconnu à sa signature et non à son type MIME. */
export function isHeif(input: Buffer): boolean {
  return input.length >= 12 && input.toString('latin1', 4, 8) === 'ftyp' && HEIF_BRANDS.has(input.toString('latin1', 8, 12));
}

/**
 * Normalisation d'une photo dès sa réception, avant tout OCR, lecture de
 * code-barres ou appel Ollama (#208) : orientation EXIF appliquée aux pixels,
 * puis réencodage JPEG sans AUCUNE métadonnée (EXIF dont GPS, XMP, IPTC,
 * profil ICC converti en sRGB). sharp retire les métadonnées par défaut :
 * ni `withMetadata` ni `keepExif` ne doivent être ajoutés ici.
 *
 * HEIC (#255) : le sharp précompilé lit l'en-tête HEIF mais ne décode pas le
 * HEVC des iPhone ; la photo est alors décodée par libheif (WebAssembly),
 * rotation du conteneur appliquée, puis suit le même chemin.
 */
export async function normalizeScanImage(input: Buffer): Promise<Buffer> {
  try {
    return await normalize(sharp(input, { limitInputPixels: MAX_INPUT_PIXELS, failOn: 'error' }));
  } catch (error) {
    if (!isHeif(input)) throw error;
  }
  const { width, height, data } = await decodeHeif(input);
  return normalize(sharp(Buffer.from(data.buffer, data.byteOffset, data.byteLength), { raw: { width, height, channels: 4 }, limitInputPixels: MAX_INPUT_PIXELS }));
}

function normalize(image: ReturnType<typeof sharp>): Promise<Buffer> {
  return image
    .rotate()
    .resize({ width: MAX_SCAN_DIMENSION, height: MAX_SCAN_DIMENSION, fit: 'inside', withoutEnlargement: true })
    .flatten({ background: '#ffffff' })
    .jpeg({ quality: 92, chromaSubsampling: '4:4:4' })
    .toBuffer();
}

/** Première image du fichier HEIF, taille vérifiée AVANT le décodage des pixels. */
async function decodeHeif(input: Buffer): Promise<{ width: number; height: number; data: Uint8ClampedArray }> {
  const images = await decodeHeic.all({ buffer: input }).catch(() => {
    throw new ScanImageError('image-heic-illisible');
  });
  try {
    const [first] = images;
    if (!first) throw new ScanImageError('image-heic-illisible');
    if (first.width * first.height > MAX_INPUT_PIXELS) {
      throw new ScanImageError('image-trop-grande');
    }
    return await first.decode().catch(() => {
      throw new ScanImageError('image-heic-illisible');
    });
  } finally {
    images.dispose();
  }
}
