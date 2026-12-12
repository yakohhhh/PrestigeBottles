/**
 * Permissions-Policy des réponses JSON de NestJS : mêmes fonctionnalités que la
 * politique des pages (lib/security-headers.ts), toutes refusées. La caméra,
 * autorisée sur le site pour le scan, ne sert à rien sur une réponse d'API (#265).
 */
export const API_PERMISSIONS_POLICY = 'camera=(), microphone=(), geolocation=(), browsing-topics=(), payment=()';
