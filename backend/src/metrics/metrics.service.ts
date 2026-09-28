import { Injectable } from '@nestjs/common';
import { Registry, collectDefaultMetrics } from 'prom-client';

/**
 * Registre Prometheus du backend. Chaque instance a son propre registre
 * (pas le registre global de prom-client) pour que les tests restent isolés.
 */
@Injectable()
export class MetricsService {
  readonly registry = new Registry();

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
