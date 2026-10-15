import { CanActivate, ExecutionContext, Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { createHash, timingSafeEqual } from 'node:crypto';
import type { Request } from 'express';

/** Même exigence que AUTH_SECRET : un jeton court se devinerait, et /metrics n'est pas limité. */
const MIN_PRODUCTION_TOKEN_LENGTH = 32;
const digest = (value: string) => createHash('sha256').update(value).digest();

/**
 * Protège `/metrics` : la route proxy Next (`/backend-api/*`) relaie n'importe
 * quel chemin, l'endpoint serait donc public sans ce garde.
 *
 * - `METRICS_TOKEN` défini : `Authorization: Bearer <token>` obligatoire.
 * - Non défini : autorisé en dev, refusé en production.
 */
@Injectable()
export class MetricsTokenGuard implements CanActivate {
  private readonly logger = new Logger(MetricsTokenGuard.name);
  /** Prometheus interroge toutes les 15 s : une erreur de configuration n'est journalisée qu'une fois. */
  private configurationLogged = false;

  private logConfigurationError(message: string) {
    if (this.configurationLogged) return;
    this.configurationLogged = true;
    this.logger.error(message);
  }

  canActivate(context: ExecutionContext): boolean {
    const expected = process.env.METRICS_TOKEN;
    const production = process.env.NODE_ENV === 'production';
    if (!expected) {
      if (production) {
        // Réponse générique : ne pas indiquer au client quelle variable manque.
        this.logConfigurationError('Metrics disabled: METRICS_TOKEN is not configured');
        throw new UnauthorizedException();
      }
      return true;
    }
    if (production && expected.length < MIN_PRODUCTION_TOKEN_LENGTH) {
      this.logConfigurationError(`Metrics disabled: METRICS_TOKEN must be at least ${MIN_PRODUCTION_TOKEN_LENGTH} characters`);
      throw new UnauthorizedException();
    }

    const request = context.switchToHttp().getRequest<Request>();
    const header = request.headers.authorization ?? '';
    const provided = header.startsWith('Bearer ') ? header.slice(7) : '';
    // Comparaison d'empreintes de taille fixe : ne révèle pas la longueur du jeton.
    if (!timingSafeEqual(digest(provided), digest(expected))) {
      throw new UnauthorizedException();
    }
    return true;
  }
}
