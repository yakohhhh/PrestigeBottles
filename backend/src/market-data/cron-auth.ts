import { createHash, timingSafeEqual } from 'node:crypto';

export type CronAuthorization = { ok: true } | { ok: false; status: 401 | 503; message: string };

function digest(value: string): Buffer {
  return createHash('sha256').update(value).digest();
}

/**
 * Autorisation de la route cron (convention Vercel Cron) :
 * `Authorization: Bearer ${CRON_SECRET}`, comparaison à temps constant
 * (empreintes de même longueur). En production, un secret absent rend la
 * route indisponible (503) plutôt que publique ; en développement, la route
 * reste appelable sans secret pour les essais locaux.
 */
export function authorizeCron(header: string | null | undefined, secret: string | undefined, production: boolean): CronAuthorization {
  const expected = secret?.trim();
  if (!expected) {
    return production ? { ok: false, status: 503, message: 'CRON_SECRET non configuré' } : { ok: true };
  }
  const provided = header?.startsWith('Bearer ') ? header.slice('Bearer '.length).trim() : '';
  if (!provided || !timingSafeEqual(digest(provided), digest(expected))) {
    return { ok: false, status: 401, message: 'Non autorisé' };
  }
  return { ok: true };
}
