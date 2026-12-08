/**
 * Modules gelés (#210) : marketplace, panier, entrepôts et requêtes IA sont
 * désactivés en production, comme les rapports et le récit de succession
 * (#189). Le code et les tests restent en place.
 * NEXT_PUBLIC_ENABLE_FROZEN_FEATURES=1 les réactive (tests e2e, démonstration).
 * Accès littéral à process.env : Next inline ces valeurs dans le navigateur.
 */
export type FrozenFeature = 'marketplace' | 'cart' | 'storage' | 'aiQuery' | 'reports';

export function isFeatureEnabled(feature: FrozenFeature): boolean {
  void feature; // shortcut: un seul interrupteur pour tous les modules gelés ; un drapeau par module si l'un d'eux est dégelé.
  return process.env.NODE_ENV !== 'production' || process.env.NEXT_PUBLIC_ENABLE_FROZEN_FEATURES === '1';
}

/** Chemins d'API (sans le préfixe `api/`) servis par chaque module gelé. */
const FROZEN_API_PATHS: [FrozenFeature, RegExp][] = [
  ['marketplace', /^listings(\/|$)/],
  ['cart', /^cart(\/|$)/],
  ['storage', /^storage(\/|$)/],
  ['aiQuery', /^ai\/query$/],
  ['reports', /^reports(\/|$)/],
  ['reports', /^ai\/reports\//],
];

const FROZEN_PAGES: [FrozenFeature, string][] = [
  ['marketplace', '/dashboard/marketplace'],
  ['cart', '/dashboard/checkout'],
  ['cart', '/cart'],
  ['reports', '/dashboard/reports'],
];

export function isFrozenApiPath(path: string): boolean {
  return FROZEN_API_PATHS.some(([feature, pattern]) => pattern.test(path) && !isFeatureEnabled(feature));
}

export function isFrozenPage(pathname: string): boolean {
  return FROZEN_PAGES.some(([feature, page]) =>
    (pathname === page || pathname.startsWith(`${page}/`)) && !isFeatureEnabled(feature));
}
