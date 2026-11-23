/**
 * Couverture espagnole publiée à chaque collecte (#69) : cuvées et couples
 * vin × millésime espagnols avec au moins 3 ventes DISTINCTES sur 36 mois.
 *
 * La règle « vente distincte » n'existe qu'à un endroit : `saleKeyOf` /
 * `countDistinctSales` du moteur de cote (`backend/src/market/cote.ts`, #194),
 * que ce module adapte aux lignes du jeu `faits-publics` (colonnes snake_case).
 * Plusieurs lots d'une même vacation comptent pour une vente ; les prix de
 * détail et les natures hors cote ne sont jamais des ventes.
 */
import { COTE_LOOKBACK_DAYS, countDistinctSales, isCoteKind, saleKeyOf } from '../../backend/src/market/cote.ts';

const WINDOW_MS = COTE_LOOKBACK_DAYS * 86_400_000;

/** Ligne du jeu → entrée de `saleKeyOf`. */
const lotOf = (row) => ({
  kind: row.kind ?? null,
  venue: row.venue ?? null,
  saleName: row.sale_name ?? null,
  observedAt: row.observed_at,
  sourceId: 'faits-publics',
  reference: row.external_ref ?? null,
  id: row.external_ref ?? `${row.wine_name}|${row.vintage}|${row.observed_at}`,
});

/** Clé d'une vente distincte (maison + date + vacation), identique à celle du moteur. */
export const venteDistincte = (row) => saleKeyOf(lotOf(row));

/** Nombre de ventes distinctes d'une liste de lignes (même rattachement des vacations que le moteur). */
export const nombreVentesDistinctes = (rows) => countDistinctSales(rows.map(lotOf));

/** Ventes conclues (natures retenues par la cote) des 36 mois précédant `version` (AAAA-MM-JJ). */
export function ventesRecentes(rows, version) {
  const now = Date.parse(`${version}T12:00:00Z`);
  return rows.filter((row) => isCoteKind(row.kind) && now - Date.parse(row.observed_at) <= WINDOW_MS);
}

function countDistinct(rows, key) {
  const groups = new Map();
  for (const row of rows) {
    const k = key(row);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(row);
  }
  return [...groups].map(([k, list]) => [k, nombreVentesDistinctes(list)]);
}

/**
 * `referentiel` : vins `{ name, producer, country }`. Renvoie les cuvées
 * (`wine_name`) et les couples (`wine_name millésime`) espagnols avec au moins
 * `min` ventes distinctes, triés par nombre décroissant puis par nom.
 */
export function couvertureEspagne(rows, referentiel, version, min = 3) {
  const spanish = new Set(referentiel.filter((wine) => wine.country === 'ES').map((wine) => `${wine.producer}|${wine.name}`));
  const recent = ventesRecentes(rows, version).filter((row) => spanish.has(`${row.producer}|${row.wine_name}`));
  const sort = (list) => list.filter(([, n]) => n >= min).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'fr'));
  return {
    cuveesReferentiel: spanish.size,
    lignesVentes: recent.length,
    cuvees: sort(countDistinct(recent, (row) => row.wine_name)),
    couples: sort(countDistinct(recent, (row) => `${row.wine_name} ${row.vintage}`)),
  };
}
