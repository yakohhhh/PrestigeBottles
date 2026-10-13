import { describe, expect, it } from 'vitest';
import {
  BadRequestException,
  HttpException,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import type { ArgumentsHost, CallHandler, ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AxiosError } from 'axios';
import { firstValueFrom, of, throwError } from 'rxjs';
import { AllExceptionsFilter } from '../common/http-exception.filter';
import { classifyError } from './error-classification';
import { FeatureEventInterceptor } from './feature-event.interceptor';
import { MetricsService } from './metrics.service';
import { TrackEvent } from './track-event.decorator';

class FakeController {
  @TrackEvent('auth', 'login')
  login() {}

  untracked() {}
}

function contextFor(handler: () => void): ExecutionContext {
  return { getHandler: () => handler } as unknown as ExecutionContext;
}

async function values(metrics: MetricsService, name: 'featureEventsTotal' | 'errorsTotal') {
  return (await metrics[name].get()).values;
}

describe('classifyError', () => {
  it('catégorise les HttpException par statut', () => {
    expect(classifyError(new BadRequestException())).toBe('validation');
    expect(classifyError(new UnauthorizedException())).toBe('auth');
    expect(classifyError(new NotFoundException())).toBe('not_found');
    expect(classifyError(new HttpException('locked', 429))).toBe('rate_limit');
    expect(classifyError(new ServiceUnavailableException())).toBe('upstream');
    expect(classifyError(new HttpException('teapot', 418))).toBe('client');
  });

  it('classe les pannes de dépendances externes en upstream', () => {
    expect(classifyError(new AxiosError('boom'))).toBe('upstream');
    expect(classifyError(Object.assign(new Error('refused'), { code: 'ECONNREFUSED' }))).toBe('upstream');
    expect(classifyError(Object.assign(new Error('slow'), { name: 'TimeoutError' }))).toBe('upstream');
  });

  it('classe le reste en internal', () => {
    expect(classifyError(new Error('bug'))).toBe('internal');
    expect(classifyError('string thrown')).toBe('internal');
  });
});

describe('FeatureEventInterceptor', () => {
  const controller = new FakeController();

  it('compte un succès sur un handler annoté', async () => {
    const metrics = new MetricsService();
    const interceptor = new FeatureEventInterceptor(new Reflector(), metrics);
    const next: CallHandler = { handle: () => of({ ok: true }) };

    await firstValueFrom(interceptor.intercept(contextFor(controller.login), next));

    expect(await values(metrics, 'featureEventsTotal')).toEqual([
      expect.objectContaining({
        value: 1,
        labels: { feature: 'auth', event: 'login', outcome: 'success', error_type: 'none' },
      }),
    ]);
  });

  it('compte un échec avec sa catégorie et relaie l’erreur', async () => {
    const metrics = new MetricsService();
    const interceptor = new FeatureEventInterceptor(new Reflector(), metrics);
    const error = new UnauthorizedException();
    const next: CallHandler = { handle: () => throwError(() => error) };

    await expect(firstValueFrom(interceptor.intercept(contextFor(controller.login), next))).rejects.toBe(error);

    expect((await values(metrics, 'featureEventsTotal'))[0].labels).toMatchObject({
      outcome: 'failure',
      error_type: 'auth',
    });
  });

  it('ignore les handlers non annotés', async () => {
    const metrics = new MetricsService();
    const interceptor = new FeatureEventInterceptor(new Reflector(), metrics);
    await firstValueFrom(interceptor.intercept(contextFor(controller.untracked), { handle: () => of(null) }));

    expect(await values(metrics, 'featureEventsTotal')).toHaveLength(0);
  });
});

describe('AllExceptionsFilter + métriques', () => {
  function hostFor(routePath?: string) {
    const response = { status: () => response, json: () => response, setHeader: () => undefined };
    const request = { method: 'GET', url: '/x', route: routePath ? { path: routePath } : undefined };
    return {
      switchToHttp: () => ({ getResponse: () => response, getRequest: () => request }),
    } as unknown as ArgumentsHost;
  }

  it('enregistre l’erreur avec la feature de la route', async () => {
    const metrics = new MetricsService();
    new AllExceptionsFilter(metrics).catch(new NotFoundException(), hostFor('/api/bottles/:id'));

    expect((await values(metrics, 'errorsTotal'))[0]).toMatchObject({
      value: 1,
      labels: { feature: 'bottles', type: 'not_found' },
    });
  });

  it('fonctionne toujours sans MetricsService', () => {
    expect(() => new AllExceptionsFilter().catch(new BadRequestException(), hostFor())).not.toThrow();
  });
});
