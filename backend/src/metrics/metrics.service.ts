import { Injectable, Logger } from '@nestjs/common';
import { Counter, Gauge, Histogram, Registry, collectDefaultMetrics } from 'prom-client';
import type { ErrorType } from './error-classification';

export interface FeatureEvent {
  feature: string;
  event: string;
  outcome: 'success' | 'failure';
  errorType?: ErrorType;
  durationMs?: number;
}

/**
 * Registre Prometheus du backend. Chaque instance a son propre registre
 * (pas le registre global de prom-client) pour que les tests restent isolés.
 */
@Injectable()
export class MetricsService {
  readonly registry = new Registry();
  private readonly logger = new Logger('FeatureEvent');

  /** Nombre de requêtes → trafic et taux d'erreur (status_code 5xx / total). */
  readonly httpRequestsTotal = new Counter({
    name: 'pb_http_requests_total',
    help: 'Nombre de requêtes HTTP traitées, par feature et route',
    labelNames: ['feature', 'method', 'route', 'status_code'] as const,
    registers: [this.registry],
  });

  /** Latence → p50/p95/p99 par feature. Buckets larges : OCR et IA sont lents. */
  readonly httpRequestDuration = new Histogram({
    name: 'pb_http_request_duration_seconds',
    help: 'Durée des requêtes HTTP en secondes, par feature et route',
    labelNames: ['feature', 'method', 'route', 'status_code'] as const,
    // Bornes à 10 s et 25 s : seuils des flows lents (OCR, scan, IA) ; 60 s couvre la coupure du proxy (55 s).
    buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10, 15, 20, 25, 30, 40, 60],
    registers: [this.registry],
  });

  readonly httpRequestsInFlight = new Gauge({
    name: 'pb_http_requests_in_flight',
    help: 'Requêtes HTTP en cours de traitement',
    registers: [this.registry],
  });

  /** Utilisation et fiabilité des flows critiques (`@TrackEvent`). */
  readonly featureEventsTotal = new Counter({
    name: 'pb_feature_events_total',
    help: 'Événements métier des flows critiques, par feature et résultat',
    labelNames: ['feature', 'event', 'outcome', 'error_type'] as const,
    registers: [this.registry],
  });

  /** Toutes les erreurs renvoyées au client, catégorisées par feature. */
  readonly errorsTotal = new Counter({
    name: 'pb_errors_total',
    help: 'Erreurs renvoyées par le backend, par feature et catégorie',
    labelNames: ['feature', 'type'] as const,
    registers: [this.registry],
  });

  /**
   * Échecs d'une dépendance externe, même quand l'appelant bascule sur une
   * solution de repli (Ollama → Tesseract) : la réponse au client reste un succès.
   */
  readonly dependencyFailuresTotal = new Counter({
    name: 'pb_dependency_failures_total',
    help: 'Appels en échec vers une dépendance externe, par dépendance et opération',
    labelNames: ['dependency', 'operation'] as const,
    registers: [this.registry],
  });

  constructor() {
    this.registry.setDefaultLabels({ app: 'prestige-bottles-backend' });
    // CPU, mémoire, event loop lag, GC… exposés sous le préfixe `pb_`.
    collectDefaultMetrics({ register: this.registry, prefix: 'pb_' });
  }

  trackFeatureEvent({ feature, event, outcome, errorType, durationMs }: FeatureEvent) {
    const error_type = errorType ?? 'none';
    this.featureEventsTotal.inc({ feature, event, outcome, error_type });

    // Log JSON d'une ligne : exploitable par un agrégateur (Loki, Datadog…).
    // Aucune donnée personnelle (email, userId) : seulement le résultat du flow.
    const line = JSON.stringify({ kind: 'feature_event', feature, event, outcome, error_type, duration_ms: durationMs });
    if (outcome === 'failure') this.logger.warn(line);
    else this.logger.log(line);
  }

  recordDependencyFailure(dependency: string, operation: string) {
    this.dependencyFailuresTotal.inc({ dependency, operation });
  }

  recordError(feature: string, type: ErrorType) {
    this.errorsTotal.inc({ feature, type });
  }

  get contentType(): string {
    return this.registry.contentType;
  }

  async render(): Promise<string> {
    return this.registry.metrics();
  }
}
