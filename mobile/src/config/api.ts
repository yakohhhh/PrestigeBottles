/**
 * Adresse de l'API utilisée par l'application mobile.
 *
 * L'application appelle les mêmes routes que le site, avec un jeton Bearer au
 * lieu du cookie HttpOnly du navigateur :
 * - par le site : `https://<site>/backend-api` (proxy Next, backend embarqué
 *   en production Vercel) ;
 * - ou directement le backend Nest : `http://<hôte>:3001/api`.
 *
 * Ordre de résolution :
 * 1. `EXPO_PUBLIC_API_BASE_URL` (fixé au build, ex. `https://prestigebottles.example/backend-api`) ;
 * 2. en développement, l'hôte du serveur Metro (`hostUri` d'Expo) : un
 *    téléphone sur le même réseau joint `http://192.168.x.x:3000/backend-api`,
 *    le site lancé par `npm run dev` à la racine du dépôt ;
 * 3. à défaut, `http://localhost:3000/backend-api` (simulateur iOS, web).
 */

export const DEFAULT_DEV_PORT = 3000;
export const BACKEND_PROXY_PATH = '/backend-api';

export interface ApiBaseInputs {
  /** Valeur de `EXPO_PUBLIC_API_BASE_URL`. */
  configured?: string | null;
  /** `Constants.expoConfig.hostUri` : `192.168.1.20:8081` en développement. */
  hostUri?: string | null;
  /** Vrai sur Android : `localhost` y désigne l'appareil lui-même, l'hôte est 10.0.2.2 (émulateur). */
  androidEmulator?: boolean;
}

/** Retire la barre finale et refuse ce qui n'est pas une URL http(s) absolue. */
export function normalizeApiBase(value: string): string | null {
  const trimmed = value.trim().replace(/\/+$/, '');
  if (!/^https?:\/\/[^/\s]+/i.test(trimmed)) return null;
  return trimmed;
}

/** Hôte (sans port) du serveur Metro, ou null s'il est absent ou illisible. */
export function hostFromHostUri(hostUri: string | null | undefined): string | null {
  if (!hostUri) return null;
  const withoutScheme = hostUri.replace(/^[a-z]+:\/\//i, '');
  const host = withoutScheme.split('/')[0];
  // IPv6 entre crochets : [::1]:8081
  if (host.startsWith('[')) {
    const end = host.indexOf(']');
    return end > 0 ? host.slice(0, end + 1) : null;
  }
  const name = host.split(':')[0];
  return name ? name : null;
}

export function resolveApiBase({ configured, hostUri, androidEmulator }: ApiBaseInputs): string {
  if (configured) {
    const normalized = normalizeApiBase(configured);
    if (normalized) return normalized;
  }
  let host = hostFromHostUri(hostUri) ?? 'localhost';
  // L'émulateur Android joint la machine hôte par 10.0.2.2.
  if (androidEmulator && (host === 'localhost' || host === '127.0.0.1')) host = '10.0.2.2';
  return `http://${host}:${DEFAULT_DEV_PORT}${BACKEND_PROXY_PATH}`;
}

/** Une API en clair hors réseau local exposerait le jeton : signalé à l'écran de connexion. */
export function isInsecureRemoteBase(base: string): boolean {
  try {
    const { protocol, hostname } = new URL(base);
    if (protocol === 'https:') return false;
    return !(
      hostname === 'localhost' ||
      hostname === '127.0.0.1' ||
      hostname === '10.0.2.2' ||
      /^10\./.test(hostname) ||
      /^192\.168\./.test(hostname) ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(hostname) ||
      hostname.endsWith('.local')
    );
  } catch {
    return true;
  }
}
