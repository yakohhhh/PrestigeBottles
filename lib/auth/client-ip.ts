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
 * (`trust proxy: loopback`, qui n'accepte ces en-têtes que depuis loopback).
 */
export function getTrustedClientIp(request: { headers: Headers }): string {
  const platformIp = request.headers.get('x-real-ip')?.trim();
  if (platformIp && /^[0-9a-fA-F:.]+$/.test(platformIp)) {
    return platformIp;
  }
  return '127.0.0.1';
}
