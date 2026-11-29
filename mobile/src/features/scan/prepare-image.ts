/**
 * Photo préparée avant l'envoi, comme sur le site (`lib/scan/prepare-image.ts`, #255) :
 * 2 000 px au plus sur le grand côté, JPEG qualité 0,8 (≈ 0,5 à 1,5 Mo).
 * En production, le site refuse toute requête de plus de 4,5 Mo (Vercel) :
 * une photo de 12 Mpx envoyée telle quelle serait refusée. Le JPEG produit
 * par ImageManipulator ne garde aucune métadonnée (GPS compris) et convertit
 * le HEIC des iPhone.
 */
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import type { ScanImage } from '../../api/types';

export const SCAN_MAX_SIDE = 2000;
export const SCAN_JPEG_QUALITY = 0.8;

export interface SourcePhoto {
  uri: string;
  width?: number;
  height?: number;
}

/** Taille de sortie : grand côté ramené à `maxSide`, proportions gardées ; null si déjà assez petite. */
export function scanResizeTarget(
  width: number | undefined,
  height: number | undefined,
  maxSide = SCAN_MAX_SIDE,
): { width: number } | { height: number } | null {
  if (!width || !height || width <= 0 || height <= 0) return { width: maxSide };
  if (Math.max(width, height) <= maxSide) return null;
  return width >= height ? { width: maxSide } : { height: maxSide };
}

export async function prepareScanImage(photo: SourcePhoto): Promise<ScanImage> {
  const context = ImageManipulator.manipulate(photo.uri);
  const target = scanResizeTarget(photo.width, photo.height);
  // Taille inconnue : on ne réduit pas à l'aveugle une photo peut-être déjà petite.
  if (target && photo.width && photo.height) context.resize(target);
  const image = await context.renderAsync();
  const saved = await image.saveAsync({ compress: SCAN_JPEG_QUALITY, format: SaveFormat.JPEG });
  return { uri: saved.uri, mimeType: 'image/jpeg', name: 'etiquette.jpg' };
}
