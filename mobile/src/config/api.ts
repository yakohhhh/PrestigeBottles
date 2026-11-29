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
 * 2. en développement, le serveur Metro lui-même (`hostUri` d'Expo, port
 *    compris) : `http://192.168.x.x:8081/backend-api`, relayé par Metro vers le
 *    site local (`metro.config.js`). Un seul port à joindre, et le tunnel Expo
 *    (`npm run dev -- --tunnel`) sert aussi l'API ;
 * 3. à défaut, `http://localhost:8081/backend-api` (simulateur iOS, web).
 */

export const DEFAULT_DEV_PORT = 8081;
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

/** Hôte et port du serveur Metro (`192.168.1.20:8081`, `abc.exp.direct`), ou null. */
export function metroAuthority(hostUri: string | null | undefined): { host: string; port: string | null } | null {
  if (!hostUri) return null;
  const authority = hostUri.replace(/^[a-z]+:\/\//i, '').split('/')[0];
  // IPv6 entre crochets : [::1]:8081
  const match = authority.match(/^(\[[^\]]+\]|[^:]+)(?::(\d+))?$/);
  if (!match || !match[1]) return null;
  return { host: match[1], port: match[2] ?? null };
}

/** Hôte (sans port) du serveur Metro, ou null s'il est absent ou illisible. */
export function hostFromHostUri(hostUri: string | null | undefined): string | null {
  return metroAuthority(hostUri)?.host ?? null;
}

export function resolveApiBase({ configured, hostUri, androidEmulator }: ApiBaseInputs): string {
  if (configured) {
    const normalized = normalizeApiBase(configured);
    if (normalized) return normalized;
  }
  const metro = metroAuthority(hostUri);
  let host = metro?.host ?? 'localhost';
  // L'émulateur Android joint la machine hôte par 10.0.2.2.
  if (androidEmulator && (host === 'localhost' || host === '127.0.0.1')) host = '10.0.2.2';
  const port = metro ? metro.port : String(DEFAULT_DEV_PORT);
  // Tunnel Expo (exp.direct, sans port) : passe par Internet, donc en HTTPS (le jeton y circule).
  const scheme = /\.exp\.direct$/i.test(host) ? 'https' : 'http';
  return `${scheme}://${host}${port ? `:${port}` : ''}${BACKEND_PROXY_PATH}`;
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
