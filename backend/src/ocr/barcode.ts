import sharp from 'sharp';
import {
  BarcodeFormat,
  BinaryBitmap,
  ChecksumException,
  DecodeHintType,
  FormatException,
  HybridBinarizer,
  MultiFormatReader,
  NotFoundException,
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

/**
 * Exceptions « normales » de zxing : aucun code, clé ou format invalide dans la
 * variante. Reconnues par leur genre (`static kind`, lu par `getKind()`), une
 * chaîne écrite dans la bibliothèque : `error.name` et le nom des classes sont
 * raccourcis par la minification, et `instanceof` échoue déjà dans zxing 0.23
 * (d'où cet avertissement « non-ReaderException »).
 */
const READER_EXCEPTION_KINDS = new Set([NotFoundException.kind, ChecksumException.kind, FormatException.kind]);

/** Genre zxing d'une erreur (`getKind()`, à défaut `kind` de sa classe), sinon null. */
export function zxingKind(error: unknown): string | null {
  if (!(error instanceof Error)) return null;
  const getKind = (error as { getKind?: unknown }).getKind;
  const kind = typeof getKind === 'function' ? getKind.call(error) : (error.constructor as { kind?: unknown } | undefined)?.kind;
  return typeof kind === 'string' ? kind : null;
}

/**
 * Avertissement émis par @zxing/library 0.23 (`MultiFormatReader.decodeInternal`)
 * à chaque variante sans code-barres : « non-ReaderException from reader » suivi
 * d'une NotFoundException et de sa pile. Seul ce message précis est reconnu ;
 * une vraie erreur du lecteur (TypeError…) reste journalisée.
 */
export function isZxingNotFoundWarning(args: unknown[]): boolean {
  const [message, error] = args;
  return (
    typeof message === 'string' &&
    message.startsWith('MultiFormatReader: non-ReaderException from reader') &&
    READER_EXCEPTION_KINDS.has(zxingKind(error) ?? '')
  );
}

/**
 * Exécute un décodage zxing (synchrone) en écartant ses avertissements
 * « aucun code trouvé ». `console.warn` est remplacé pendant l'appel seulement
 * et toujours restauré : l'appel étant synchrone, aucun autre code ne peut
 * journaliser entre-temps, et les autres avertissements passent tels quels.
 */
export function withoutZxingNotFoundWarnings<T>(decode: () => T): T {
  const original = console.warn;
  console.warn = (...args: unknown[]) => {
    if (!isZxingNotFoundWarning(args)) original.apply(console, args);
  };
  try {
    return decode();
  } finally {
    console.warn = original;
  }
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
    const text = withoutZxingNotFoundWarnings(() =>
      reader.decodeWithState(new BinaryBitmap(new HybridBinarizer(source))).getText(),
    );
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
