/**
 * Adaptations par plateforme. L'identité est la même partout ; seules les
 * zones tactiles et la hauteur de la barre d'onglets changent.
 */
import { Platform } from 'react-native';

/** Hauteur utile de la barre d'onglets, hors zone sûre du bas. */
export const TAB_BAR_HEIGHT = 64;
/** Marge basse minimale quand l'appareil n'a pas de zone sûre. */
export const TAB_BAR_PADDING_BOTTOM = Platform.OS === 'ios' ? 0 : 8;
/** Diamètre du bouton central de scan. */
export const TAB_BAR_SCAN_SIZE = 56;

/** Zone tactile élargie : Android demande des cibles plus grandes. */
export function platformHitSlop(): { top: number; bottom: number; left: number; right: number } {
  const size = Platform.OS === 'android' ? 12 : 8;
  return { top: size, bottom: size, left: size, right: size };
}
