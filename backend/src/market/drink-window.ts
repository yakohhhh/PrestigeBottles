import { Region } from '../shared/types';
import { say } from '../common/lang';

/** Fenêtres de dégustation indicatives (années après le millésime) par région. */
export const DRINK_WINDOWS: Record<string, { from: number; to: number }> = {
  Bordeaux: { from: 8, to: 35 },
  Bourgogne: { from: 5, to: 25 },
  Champagne: { from: 4, to: 20 },
  Rhone: { from: 5, to: 25 },
  Loire: { from: 3, to: 15 },
  Alsace: { from: 3, to: 15 },
  Languedoc: { from: 2, to: 10 },
  Provence: { from: 1, to: 6 },
  Autre: { from: 3, to: 15 },
};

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
}

/**
 * Fenêtre de dégustation par bouteille (#79). Déterministe ; null pour les
 * cuvées non millésimées (pas de garde longue).
 */
export function computeDrinkWindow(region: Region | string, millesime: string): DrinkWindow | null {
  if (!/^\d{4}$/.test(millesime)) return null;

  const vintage = Number(millesime);
  const window = DRINK_WINDOWS[region] ?? DRINK_WINDOWS.Autre;
  const from = vintage + window.from;
  const to = vintage + window.to;
  const currentYear = new Date().getFullYear();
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

  return { from, to, status, position, label };
}
