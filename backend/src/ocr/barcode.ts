import sharp from 'sharp';
import {
  BarcodeFormat,
  BinaryBitmap,
  DecodeHintType,
  HybridBinarizer,
  MultiFormatReader,
  RGBLuminanceSource,
} from '@zxing/library';

/** Formats imprimés sur les bouteilles vendues au détail. */
const FORMATS = [BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A, BarcodeFormat.UPC_E];

/** Clé de contrôle GS1 (EAN-8, UPC-A, EAN-13, GTIN-14). */
export function isValidGtin(code: string): boolean {
  if (!/^(\d{8}|\d{12,14})$/.test(code)) return false;
  const digits = code.split('').map(Number);
  const check = digits.pop()!;
  const sum = digits.reverse().reduce((acc, digit, index) => acc + digit * (index % 2 === 0 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10 === check;
}

async function decodeVariant(image: ReturnType<typeof sharp>): Promise<string | null> {
  const { data, info } = await image.grayscale().raw().toBuffer({ resolveWithObject: true });
  const source = new RGBLuminanceSource(new Uint8ClampedArray(data.buffer, data.byteOffset, data.length), info.width, info.height);
  const reader = new MultiFormatReader();
  reader.setHints(new Map<DecodeHintType, unknown>([
    [DecodeHintType.POSSIBLE_FORMATS, FORMATS],
    [DecodeHintType.TRY_HARDER, true],
  ]));
  try {
    // decodeWithState conserve les réglages : decode() les réinitialise et
    // essaierait tous les formats (QR, MaxiCode…), plus lent et bruyant.
    const text = reader.decodeWithState(new BinaryBitmap(new HybridBinarizer(source))).getText();
    return isValidGtin(text) ? text : null;
  } catch {
    return null; // NotFoundException : aucun code lisible dans cette variante.
  }
}

/**
 * Code-barres EAN/UPC présent sur la photo, ou `null`. Plusieurs tailles et
 * orientations sont essayées : une contre-étiquette photographiée de biais ou
 * en basse résolution reste lisible. Aucun appel réseau.
 */
export async function decodeBarcode(imageBuffer: Buffer): Promise<string | null> {
  const metadata = await sharp(imageBuffer).metadata().catch(() => null);
  if (!metadata?.width || !metadata.height) return null;
  const widths = [...new Set([Math.min(metadata.width, 1600), 1000, 2000])];
  for (const rotate of [0, 90, 270, 180]) {
    for (const width of widths) {
      const code = await decodeVariant(sharp(imageBuffer).rotate(rotate).resize({ width, withoutEnlargement: false }).normalise());
      if (code) return code;
    }
  }
  return null;
}
