/**
 * IP cliente de confiance pour le rate limiting backend (revue PR #103, P1.2).
 *
 * On ne recopie JAMAIS le `X-Forwarded-For` entrant : il est contrôlé par le
 * client et permettait de contourner le limiteur en changeant sa valeur à
 * chaque requête. Seul `x-real-ip` — posé (et écrasé) par la plateforme de
 * confiance (Vercel/reverse proxy) — est utilisé ; à défaut (dev local, où
 * tout le trafic est loopback), on retombe sur 127.0.0.1.
 *
 * Chaîne de confiance : plateforme → serveur Next (ce code) → backend Nest
 * (identité signée HMAC, jamais le X-Forwarded-For brut).
 */
import { isIP } from 'node:net';

let warnedSharedIdentity = false;

export function getTrustedClientIp(request: { headers: Pick<Headers, 'get'> }): string {
  if (process.env.VERCEL !== '1' && process.env.TRUST_PROXY_HEADERS !== '1') {
    if (process.env.NODE_ENV === 'production' && !warnedSharedIdentity) {
      // Tous les visiteurs partageraient la même identité : limites et verrous
      // de connexion (#63) deviendraient globaux au site.
      warnedSharedIdentity = true;
      console.error('[security] Client IP unknown: set TRUST_PROXY_HEADERS=1 behind a reverse proxy that sets x-real-ip (automatic on Vercel).');
    }
    return '127.0.0.1';
  }
  const platformIp = request.headers.get('x-real-ip')?.trim();
  if (platformIp && isIP(platformIp)) {
    return platformIp;
  }
  return '127.0.0.1';
}
