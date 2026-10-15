import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { classifyError } from '../metrics/error-classification';
import { UNMATCHED_ROUTE, featureFromRoute } from '../metrics/http-metrics.middleware';
import type { MetricsService } from '../metrics/metrics.service';

/**
 * Filtre global : format d'erreur homogène et aucune fuite de stack/detail
 * interne pour les erreurs non prévues (500).
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  /** Optionnel : sans MetricsService (tests), le filtre se comporte comme avant. */
  constructor(private readonly metrics?: MetricsService) {}

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();
    const errorType = classifyError(exception);
    this.metrics?.recordError(featureFromRoute(request.route?.path ?? UNMATCHED_ROUTE), errorType);

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const body = exception.getResponse();
      const payload =
        typeof body === 'string'
          ? { statusCode: status, message: body }
          : { statusCode: status, ...(body as Record<string, unknown>) };
      // Verrouillage / rate limiting applicatif : expose le délai d'attente.
      const retryAfter = (payload as Record<string, unknown>).retryAfter;
      if (typeof retryAfter === 'number') {
        response.setHeader('Retry-After', String(retryAfter));
      } else if (status === HttpStatus.TOO_MANY_REQUESTS && !response.getHeader('Retry-After')) {
        // Toute réponse 429 indique un délai (#63), même si la source ne l'a pas fourni.
        response.setHeader('Retry-After', '60');
      }
      response.status(status).json(payload);
      return;
    }

    this.logger.error(
      `Unhandled exception (${errorType}) on ${request.method} ${request.url}`,
      exception instanceof Error ? exception.stack : String(exception),
    );
    response.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      message: 'Internal server error',
    });
  }
}
