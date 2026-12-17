import { AsyncLocalStorage } from 'node:async_hooks';

/**
 * Langue des textes générés par le serveur (#203) : raisons, alertes,
 * explications. Fixée par requête (relais web `/backend-api`) ; hors requête
 * (cron, scripts, clients sans en-tête) : français.
 */
export type Lang = 'fr' | 'es';

/** En-tête posé par le relais web : la langue de l'interface. */
export const LANG_HEADER = 'x-pb-locale';

const current = new AsyncLocalStorage<Lang>();

export function lang(): Lang {
  return current.getStore() ?? 'fr';
}

export function withLang<T>(value: Lang, run: () => T): T {
  return current.run(value, run);
}

export function langOf(value: unknown): Lang | null {
  return value === 'es' || value === 'fr' ? value : null;
}

/** Texte dans la langue de la requête : `say('Bonjour', 'Hola')`. */
export function say(fr: string, es: string): string {
  return lang() === 'es' ? es : fr;
}
