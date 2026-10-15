import { EventEmitter } from 'node:events';
import { describe, expect, it, vi } from 'vitest';
import type { Request, Response } from 'express';
import { HttpMetricsMiddleware, featureFromRoute } from './http-metrics.middleware';
import { MetricsService } from './metrics.service';

function fakeExchange(originalUrl: string, method = 'GET', path = originalUrl) {
  const request = { path, originalUrl, method } as Request & { route?: { path: string } };
  const response = Object.assign(new EventEmitter(), { statusCode: 200 }) as unknown as Response;
  return { request, response };
}

async function counterValue(metrics: MetricsService, labels: Record<string, string>) {
  const { values } = await metrics.httpRequestsTotal.get();
  return values.find((v) => Object.entries(labels).every(([k, val]) => v.labels[k] === val))?.value ?? 0;
}

describe('featureFromRoute', () => {
  it('extrait la feature des routes api/<feature>', () => {
    expect(featureFromRoute('/api/bottles/:id')).toBe('bottles');
    expect(featureFromRoute('/api/scan-and-add')).toBe('scan-and-add');
    expect(featureFromRoute('unmatched')).toBe('unknown');
  });
});

describe('HttpMetricsMiddleware', () => {
  it('compte la requête avec le template de route, pas l’URL brute', async () => {
    const metrics = new MetricsService();
    const middleware = new HttpMetricsMiddleware(metrics);
    const { request, response } = fakeExchange('/api/bottles/42');
    const next = vi.fn();

    middleware.use(request, response, next);
    expect(next).toHaveBeenCalledOnce();

    request.route = { path: '/api/bottles/:id' };
    response.statusCode = 500;
    response.emit('finish');

    expect(
      await counterValue(metrics, { feature: 'bottles', route: '/api/bottles/:id', status_code: '500', method: 'GET' }),
    ).toBe(1);
    const histogram = await metrics.httpRequestDuration.get();
    expect(histogram.values.some((v) => v.metricName === 'pb_http_request_duration_seconds_count' && v.value === 1)).toBe(true);
  });

  it('regroupe les 404 sous une route unique pour limiter la cardinalité', async () => {
    const metrics = new MetricsService();
    const { request, response } = fakeExchange('/n-importe-quoi/123');
    new HttpMetricsMiddleware(metrics).use(request, response, vi.fn());
    response.statusCode = 404;
    response.emit('finish');

    expect(await counterValue(metrics, { feature: 'unknown', route: 'unmatched', status_code: '404' })).toBe(1);
  });

  it('n’enregistre qu’une fois quand finish et close se suivent', async () => {
    const metrics = new MetricsService();
    const { request, response } = fakeExchange('/api/auth/login', 'POST');
    new HttpMetricsMiddleware(metrics).use(request, response, vi.fn());
    request.route = { path: '/api/auth/login' };
    response.emit('finish');
    response.emit('close');

    expect(await counterValue(metrics, { feature: 'auth' })).toBe(1);
    expect((await metrics.httpRequestsInFlight.get()).values[0].value).toBe(0);
  });

  it('compte une requête interrompue avant la réponse comme 499, pas comme un succès', async () => {
    const metrics = new MetricsService();
    const { request, response } = fakeExchange('/api/ocr/scan', 'POST');
    new HttpMetricsMiddleware(metrics).use(request, response, vi.fn());
    request.route = { path: '/api/ocr/scan' };
    // statusCode vaut encore 200 par défaut, mais la réponse n'a jamais été envoyée.
    response.emit('close');

    expect(await counterValue(metrics, { feature: 'ocr', status_code: '499' })).toBe(1);
    expect(await counterValue(metrics, { feature: 'ocr', status_code: '200' })).toBe(0);
  });

  it('ignore le scrape /metrics', async () => {
    const metrics = new MetricsService();
    // Monté par Nest sur un chemin : `path` vaut '/', seul `originalUrl` est complet.
    const { request, response } = fakeExchange('/metrics?x=1', 'GET', '/');
    new HttpMetricsMiddleware(metrics).use(request, response, vi.fn());
    response.emit('finish');

    expect((await metrics.httpRequestsTotal.get()).values).toHaveLength(0);
  });
});
