import { matchKey } from './normalize';

/**
 * Mentions de vieillissement des vins espagnols (« joven », « roble »,
 * « crianza », « reserva », « gran reserva ») : elles distinguent des cuvées
 * de prix très différents (Viña Tondonia Reserva ≈ 43 €, Gran Reserva ≈ 290 €)
 * et sont donc discriminantes dans l'appariement (#196).
 */
export type AgingMention = 'joven' | 'roble' | 'crianza' | 'reserva' | 'gran_reserva';

export const AGING_MENTIONS: readonly AgingMention[] = ['joven', 'roble', 'crianza', 'reserva', 'gran_reserva'];

/**
 * Mention lue dans un libellé, sinon null. « Reserva Especial » (Vega Sicilia
 * Único) est un nom de cuvée, pas la mention « Reserva » ; « Gran Reserva
 * Especial » (Castillo Ygay) reste une Gran Reserva.
 */
export function agingMentionOf(label: string): AgingMention | null {
  // Abréviations des catalogues et des maisons de ventes : « Gr. Rva », « Rva ».
  const key = matchKey(label).replace(/\b(gran|gr) rva\b/g, 'gran reserva').replace(/\brva\b/g, 'reserva');
  if (/\bgran reserva\b/.test(key)) return 'gran_reserva';
  if (/\breserva\b/.test(key.replace(/\breserva especial\b/g, ' '))) return 'reserva';
  if (/\bcrianza\b/.test(key)) return 'crianza';
  if (/\broble\b/.test(key)) return 'roble';
  if (/\bjoven\b/.test(key)) return 'joven';
  return null;
}

/**
 * Un libellé sans mention reste compatible avec tout vin (catalogues qui
 * l'omettent) ; un libellé qui en porte une n'est apparié qu'à un vin de même
 * mention : une Reserva n'est jamais rattachée à une Gran Reserva.
 */
export function agingMentionCompatible(label: string, wineMention: AgingMention | null): boolean {
  const wanted = agingMentionOf(label);
  return wanted === null || wanted === wineMention;
}
