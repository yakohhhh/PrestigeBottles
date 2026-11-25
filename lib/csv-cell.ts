/**
 * Cellule CSV sûre pour un tableur (#253, OWASP « CSV injection ») : une valeur
 * commençant par = + - @ (ou tabulation / retour chariot) est préfixée d'une
 * apostrophe, pour qu'Excel ou Numbers l'affichent au lieu de l'exécuter.
 */
export function csvCell(value: unknown): string {
  const raw = value === null || value === undefined ? "" : String(value);
  // Les nombres restent des nombres : -12.5 (tendance) n'est pas une formule.
  const text = typeof value !== "number" && /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}
