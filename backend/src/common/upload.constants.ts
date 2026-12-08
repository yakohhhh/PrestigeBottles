/** Limites communes des requêtes : uploads d'images (OCR) et corps JSON. */
export const MAX_IMAGE_SIZE_BYTES = 10 * 1024 * 1024; // 10 Mo
export const ALLOWED_IMAGE_MIME_REGEX = /^image\/(jpe?g|png|webp|heic|heif)$/i;
/** Corps JSON ou urlencoded accepté par l'API, NestJS comme backend embarqué ; l'écran d'import s'y tient (#259). */
export const MAX_JSON_BODY_BYTES = 1024 * 1024; // 1 Mo
