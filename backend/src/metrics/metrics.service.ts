import { Injectable } from '@nestjs/common';
import { Counter, Gauge, Histogram, Registry, collectDefaultMetrics } from 'prom-client';

/**
 * Registre Prometheus du backend. Chaque instance a son propre registre
 * (pas le registre global de prom-client) pour que les tests restent isolés.
 */
@Injectable()
export class MetricsService {
  readonly registry = new Registry();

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
    buckets: [0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10, 30],
    registers: [this.registry],
  });

  readonly httpRequestsInFlight = new Gauge({
    name: 'pb_http_requests_in_flight',
    help: 'Requêtes HTTP en cours de traitement',
    registers: [this.registry],
  });

  constructor() {
    this.registry.setDefaultLabels({ app: 'prestige-bottles-backend' });
    // CPU, mémoire, event loop lag, GC… exposés sous le préfixe `pb_`.
    collectDefaultMetrics({ register: this.registry, prefix: 'pb_' });
  }

  get contentType(): string {
    return this.registry.contentType;
  }

  async render(): Promise<string> {
    return this.registry.metrics();
  }
}
