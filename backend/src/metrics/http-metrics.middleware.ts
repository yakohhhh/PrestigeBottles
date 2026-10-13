import { Injectable, NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { MetricsService } from './metrics.service';

/** Route non résolue (404) : un seul libellé pour éviter l'explosion de cardinalité. */
export const UNMATCHED_ROUTE = 'unmatched';

/**
 * Déduit la feature depuis le template de route Nest : toutes les routes
 * métier suivent `api/<feature>/...` (ex. `/api/bottles/:id` → `bottles`).
 */
export function featureFromRoute(route: string): string {
  if (route === UNMATCHED_ROUTE) return 'unknown';
  const segments = route.split('/').filter(Boolean);
  if (segments[0] === 'api' && segments[1]) return segments[1];
  return segments[0] ?? 'root';
}

/**
 * Middleware plutôt qu'intercepteur : un intercepteur Nest ne voit pas les
 * requêtes rejetées par les guards (401 JWT, 429 throttling), qu'on veut compter.
 * On mesure à l'événement `finish`, quand le statut final est connu.
 */
@Injectable()
export class HttpMetricsMiddleware implements NestMiddleware {
  constructor(private readonly metrics: MetricsService) {}

  use(request: Request, response: Response, next: NextFunction) {
    // Le scrape Prometheus ne doit pas polluer les métriques applicatives.
    // `originalUrl` : Nest monte le middleware sur un chemin, `path` est tronqué.
    if (request.originalUrl.split('?')[0] === '/metrics') return next();

    const stopTimer = this.metrics.httpRequestDuration.startTimer();
    // Pas de label feature ici : le template de route n'est connu qu'après le
    // routage, et l'URL brute créerait une série par chemin inconnu.
    this.metrics.httpRequestsInFlight.inc();

    let recorded = false;
    const record = () => {
      if (recorded) return;
      recorded = true;
      this.metrics.httpRequestsInFlight.dec();

      // `req.route.path` = template (`/api/bottles/:id`), jamais l'URL brute
      // avec des IDs, sinon une série Prometheus par bouteille.
      const route: string = request.route?.path ?? UNMATCHED_ROUTE;
      const labels = {
        feature: featureFromRoute(route),
        method: request.method,
        route,
        status_code: String(response.statusCode),
      };
      this.metrics.httpRequestsTotal.inc(labels);
      stopTimer(labels);
    };

    response.once('finish', record);
    // Client qui coupe la connexion avant la fin : la requête compte quand même.
    response.once('close', record);
    next();
  }
}
