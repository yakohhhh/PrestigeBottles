import { intlLocale } from "@/components/dashboard/format";

/**
 * Préparation d'une photo d'étiquette avant l'envoi au scan (#255).
 *
 * - Photo trop grande ou trop lourde : réduite dans le navigateur (2 000 px au
 *   plus, ≈ 1,5 Mo en JPEG). En production, les fonctions Vercel refusent
 *   toute requête de plus de 4,5 Mo avec un message en anglais, avant même
 *   d'atteindre le serveur : la réduction doit se faire ici.
 * - HEIC (iPhone) : réencodé en JPEG quand le navigateur sait le lire
 *   (Safari) ; sinon envoyé tel quel, le serveur le convertit (libheif).
 * - Réencoder la photo retire aussi ses métadonnées (EXIF, dont le GPS) ;
 *   le serveur les retire de toute façon (#208).
 */

/** Plus grand côté envoyé : largement assez pour l'OCR et le code-barres. */
export const SCAN_MAX_DIMENSION = 2000;
/** Poids visé après réduction. */
export const SCAN_TARGET_BYTES = 1.5 * 1024 * 1024;
/** Poids maximal envoyé : sous la limite de 4,5 Mo des fonctions Vercel. */
export const SCAN_UPLOAD_MAX_BYTES = 4 * 1024 * 1024;
/** Qualités JPEG essayées tour à tour jusqu'à passer sous `SCAN_TARGET_BYTES`. */
const JPEG_QUALITIES = [0.85, 0.75, 0.65, 0.55] as const;

/** Photo refusée avant l'envoi, avec un message en français pour l'utilisateur. */
export class ScanImageError extends Error {}

const ACCEPTED_TYPES = /^image\/(jpe?g|png|webp|heic|heif)$/i;
const HEIC_TYPES = /^image\/hei[cf](-sequence)?$/i;
const HEIC_EXTENSION = /\.hei[cf]$/i;

/** Photo iPhone HEIC/HEIF (certains navigateurs ne renseignent pas son type). */
export function isHeicFile(file: Pick<File, "name" | "type">): boolean {
  return HEIC_TYPES.test(file.type) || HEIC_EXTENSION.test(file.name);
}

/** Format accepté par le scan : JPG, PNG, WebP, HEIC. */
export function isAcceptedScanImage(file: Pick<File, "name" | "type">): boolean {
  return ACCEPTED_TYPES.test(file.type) || isHeicFile(file);
}

export function formatMegabytes(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toLocaleString(intlLocale("fr"), { maximumFractionDigits: 1 })} Mo`;
}

/** Dimensions réduites pour que le plus grand côté tienne dans `max`, proportions gardées. */
export function fitWithin(width: number, height: number, max = SCAN_MAX_DIMENSION): { width: number; height: number } {
  const scale = Math.min(1, max / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

export interface DecodedImage {
  width: number;
  height: number;
  close(): void;
}

/** Accès au navigateur, remplaçables dans les tests (jsdom n'a ni décodeur ni canvas). */
export interface ImagePipeline {
  /** Décode la photo, orientation EXIF appliquée ; null si le navigateur ne sait pas la lire. */
  decode(file: Blob): Promise<DecodedImage | null>;
  /** Dessine la photo aux dimensions données et l'encode en JPEG. */
  encodeJpeg(image: DecodedImage, width: number, height: number, quality: number): Promise<Blob | null>;
}

export const browserImagePipeline: ImagePipeline = {
  async decode(file) {
    if (typeof createImageBitmap !== "function") return null;
    try {
      return await createImageBitmap(file, { imageOrientation: "from-image" });
    } catch {
      return null;
    }
  },
  async encodeJpeg(image, width, height, quality) {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) return null;
    // Fond blanc : une transparence (PNG) ne devient pas noire en JPEG.
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, width, height);
    context.drawImage(image as ImageBitmap, 0, 0, width, height);
    return new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
  },
};

/**
 * HEIC envoyé tel quel : type MIME forcé, car Chrome (Windows, Linux) n'en
 * donne souvent aucun et le serveur n'accepte que les types d'image connus.
 */
function asHeic(file: File): File {
  return HEIC_TYPES.test(file.type) ? file : new File([file], file.name, { type: "image/heic", lastModified: file.lastModified });
}

function jpegName(name: string): string {
  const base = name.replace(/\.[^./\\]+$/, "") || "photo";
  return `${base}.jpg`;
}

function tooHeavy(file: Blob, heic: boolean): ScanImageError {
  return new ScanImageError(
    heic
      ? `Photo iPhone trop lourde (${formatMegabytes(file.size)}) et illisible par ce navigateur : réglez l'appareil photo sur «\u00a0Le plus compatible\u00a0» (Réglages > Appareil photo > Formats), ou ouvrez le site dans Safari.`
      : `Photo trop lourde (${formatMegabytes(file.size)}) : ${formatMegabytes(SCAN_UPLOAD_MAX_BYTES)} au maximum. Reprenez la photo en plus basse résolution ou faites une capture d'écran de l'étiquette.`,
  );
}

/**
 * Photo prête à l'envoi : l'originale si elle est déjà légère (JPG, PNG,
 * WebP de 2 000 px et 1,5 Mo au plus), sinon un JPEG réduit. Lève une
 * `ScanImageError` si la photo n'est pas une image acceptée ou reste trop
 * lourde.
 */
export async function prepareScanImage(file: File, pipeline: ImagePipeline = browserImagePipeline): Promise<File> {
  if (!isAcceptedScanImage(file)) {
    throw new ScanImageError("Choisissez une photo au format JPG, PNG, WebP ou HEIC (iPhone).");
  }
  const heic = isHeicFile(file);
  const image = await pipeline.decode(file);

  // Le navigateur ne sait pas lire la photo (HEIC hors Safari) : le serveur s'en charge, si elle passe.
  if (!image) {
    if (file.size > SCAN_UPLOAD_MAX_BYTES) throw tooHeavy(file, heic);
    return heic ? asHeic(file) : file;
  }

  try {
    const target = fitWithin(image.width, image.height);
    const resized = target.width !== image.width || target.height !== image.height;
    if (!heic && !resized && file.size <= SCAN_TARGET_BYTES) return file;

    let best: Blob | null = null;
    for (const quality of JPEG_QUALITIES) {
      const blob = await pipeline.encodeJpeg(image, target.width, target.height, quality);
      if (!blob) break;
      if (!best || blob.size < best.size) best = blob;
      if (blob.size <= SCAN_TARGET_BYTES) break;
    }
    if (!best) {
      if (file.size > SCAN_UPLOAD_MAX_BYTES) throw tooHeavy(file, heic);
      return heic ? asHeic(file) : file;
    }
    if (best.size > SCAN_UPLOAD_MAX_BYTES) throw tooHeavy(best, false);
    return new File([best], jpegName(file.name), { type: "image/jpeg", lastModified: file.lastModified });
  } finally {
    image.close();
  }
}
