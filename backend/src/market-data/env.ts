/**
 * Lecture de l'environnement au runtime (jamais au build) : `Reflect.get`
 * évite le remplacement statique de `process.env.X` par Next. Les valeurs
 * des secrets ne sont jamais journalisées, seuls leurs noms le sont.
 */
export function envValue(name: string): string | undefined {
  const value = Reflect.get(process.env, name);
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

export function envPresent(name: string): boolean {
  return envValue(name) !== undefined;
}

/** Entier positif depuis l'environnement, sinon la valeur par défaut. */
export function envInt(name: string, fallback: number, min = 1, max = Number.MAX_SAFE_INTEGER): number {
  const raw = envValue(name);
  if (!raw) return fallback;
  const value = Number(raw);
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Math.round(value)));
}

/** Liste séparée par des virgules (`EBAY_MARKETPLACES=EBAY_FR,EBAY_GB`). */
export function envList(name: string, fallback: string[] = []): string[] {
  const raw = envValue(name);
  if (!raw) return fallback;
  return raw
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

/** URL de base surchargeable, sans barre finale. */
export function envUrl(name: string, fallback: string): string {
  return (envValue(name) ?? fallback).replace(/\/+$/, '');
}
