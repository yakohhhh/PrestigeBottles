import { say } from '../common/lang';

/**
 * Plage de dégustation publiée par une source citée (fiche du vin, règle de
 * DO citée…), en années calendaires. Le barème générique par région, sans
 * source, est retiré (#79) : un Gran Reserva de Rioja exige 5 ans de
 * vieillissement, que « Autre : 3 à 15 ans » ignorait.
 */
export interface SourcedDrinkRange {
  fromYear: number;
  toYear: number;
  /** Source citée avec la fenêtre (ex. « grapeminds, fiche du vin »). */
  source: string;
}

export type DrinkWindowStatus = 'en-garde' | 'apogee' | 'a-boire' | 'depassee';

export interface DrinkWindow {
  /** Années calendaires (ex: 2023 → 2050). */
  from: number;
  to: number;
  status: DrinkWindowStatus;
  /** Position dans la fenêtre : <0 en garde, 0..1 dans la fenêtre, >1 dépassée. */
  position: number;
  /** Libellé lisible pour l'interface. */
  label: string;
  /** Source de la fenêtre, toujours citée (#79). */
  source: string;
}

/**
 * Fenêtre de dégustation d'une bouteille (#79), seulement à partir d'une plage
 * sourcée : sans source, `null` (« fenêtre inconnue »), jamais une estimation
 * par région. Aussi `null` pour les cuvées non millésimées et une plage
 * incohérente.
 */
export function computeDrinkWindow(range: SourcedDrinkRange | null | undefined, millesime: string, now = new Date()): DrinkWindow | null {
  if (!range || !/^\d{4}$/.test(millesime) || !range.source.trim()) return null;
  const { fromYear: from, toYear: to, source } = range;
  if (!Number.isInteger(from) || !Number.isInteger(to) || to <= from) return null;

  const currentYear = now.getFullYear();
  const position = Number(((currentYear - from) / (to - from)).toFixed(3));

  let status: DrinkWindowStatus;
  let label: string;
  if (currentYear < from) {
    status = 'en-garde';
    label = say(`En phase de garde — apogée à partir de ${from}`, `En fase de guarda — apogeo a partir de ${from}`);
  } else if (currentYear > to) {
    status = 'depassee';
    label = say(`Fenêtre de dégustation dépassée (${from}–${to})`, `Ventana de consumo superada (${from}–${to})`);
  } else if (position <= 0.5) {
    status = 'apogee';
    label = say(`À son apogée (${from}–${to})`, `En su apogeo (${from}–${to})`);
  } else {
    status = 'a-boire';
    label = say(`Seconde moitié de la fenêtre (${from}–${to}) : à boire dans les prochaines années`, `Segunda mitad de la ventana (${from}–${to}): para beber en los próximos años`);
  }

  return { from, to, status, position, label, source };
}
