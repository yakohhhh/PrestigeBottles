/** Limites communes pour les uploads d'images (OCR / scan-and-add). */
export const MAX_IMAGE_SIZE_BYTES = 10 * 1024 * 1024; // 10 Mo
export const ALLOWED_IMAGE_MIME_REGEX = /^image\/(jpe?g|png|webp|heic|heif)$/i;
