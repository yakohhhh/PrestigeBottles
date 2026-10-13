import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Observable, tap } from 'rxjs';
import { classifyError } from './error-classification';
import { MetricsService } from './metrics.service';
import { TRACK_EVENT_KEY, TrackedEvent } from './track-event.decorator';

/**
 * Enregistre les événements des handlers annotés `@TrackEvent`. Intercepteur
 * (et non middleware) car il a besoin des métadonnées du handler ; les rejets
 * des guards ne sont pas des exécutions du flow et restent dans les métriques HTTP.
 */
@Injectable()
export class FeatureEventInterceptor implements NestInterceptor {
  constructor(
    private readonly reflector: Reflector,
    private readonly metrics: MetricsService,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const tracked = this.reflector.get<TrackedEvent | undefined>(TRACK_EVENT_KEY, context.getHandler());
    if (!tracked) return next.handle();

    const startedAt = performance.now();
    const elapsed = () => Math.round(performance.now() - startedAt);

    return next.handle().pipe(
      tap({
        next: () => this.metrics.trackFeatureEvent({ ...tracked, outcome: 'success', durationMs: elapsed() }),
        error: (error: unknown) =>
          this.metrics.trackFeatureEvent({
            ...tracked,
            outcome: 'failure',
            errorType: classifyError(error),
            durationMs: elapsed(),
          }),
      }),
    );
  }
}
