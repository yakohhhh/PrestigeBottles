/**
 * Dates des options des scripts de données (`--version`, `--jour`, `--date`,
 * #261) : format AAAA-MM-JJ **et** jour qui existe au calendrier (2026-02-30,
 * 2026-13-01 ou 2026-11-31 sont refusés, au lieu d'être décalés en silence par
 * `Date`).
 */

/** Vrai si `value` est un jour AAAA-MM-JJ qui existe (calendrier grégorien, UTC). */
export function estJour(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/**
 * Valeur d'une option de date, validée ; sinon une erreur qui nomme l'option et
 * la valeur reçue (le script s'arrête avec un code non nul).
 */
export function jourValide(value, option) {
  if (estJour(value)) return value;
  const recu = value === undefined || value === null || value === '' ? 'aucune valeur' : `« ${value} »`;
  const raison = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? "ce jour n'existe pas" : 'format attendu AAAA-MM-JJ';
  throw new Error(`${option} attend une date AAAA-MM-JJ qui existe (${raison}) : ${recu}`);
}
