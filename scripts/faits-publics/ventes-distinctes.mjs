/**
 * Couverture espagnole publiée à chaque collecte (#69) : cuvées et couples
 * vin × millésime espagnols avec au moins 3 ventes DISTINCTES sur 36 mois.
 *
 * Une vente distincte = maison + date + vacation (`venue`, `observed_at`,
 * `sale_name`) : plusieurs lots d'une même vacation comptent pour une vente.
 * C'est la règle que #194 introduit dans le moteur de cote (autre lot) ;
 * cette aide locale la reproduit pour le rapport de collecte et devra suivre
 * le moteur si sa définition change. Les prix de détail (`prix_marchand`) ne
 * sont jamais des ventes.
 */

const WINDOW_MS = 3 * 365 * 86_400_000;

/** Clé d'une vente distincte : maison + date + vacation. */
export const venteDistincte = (row) => `${row.venue}|${row.observed_at}|${row.sale_name ?? ''}`;

/** Ventes conclues des 36 mois précédant `version` (AAAA-MM-JJ). */
export function ventesRecentes(rows, version) {
  const now = Date.parse(`${version}T12:00:00Z`);
  return rows.filter((row) => row.kind !== 'prix_marchand' && now - Date.parse(row.observed_at) <= WINDOW_MS);
}

function countDistinct(rows, key) {
  const sales = new Map();
  for (const row of rows) {
    const k = key(row);
    if (!sales.has(k)) sales.set(k, new Set());
    sales.get(k).add(venteDistincte(row));
  }
  return [...sales].map(([k, set]) => [k, set.size]);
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
