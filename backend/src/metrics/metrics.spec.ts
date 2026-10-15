import { afterEach, describe, expect, it } from 'vitest';
import { UnauthorizedException } from '@nestjs/common';
import type { ExecutionContext } from '@nestjs/common';
import { MetricsService } from './metrics.service';
import { MetricsTokenGuard } from './metrics-token.guard';

function contextWithAuth(authorization?: string): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => ({ headers: { authorization } }) }),
  } as unknown as ExecutionContext;
}

describe('MetricsService', () => {
  it('expose les métriques par défaut au format Prometheus', async () => {
    const output = await new MetricsService().render();
    expect(output).toContain('pb_process_cpu_user_seconds_total');
    expect(output).toContain('app="prestige-bottles-backend"');
  });

  it('isole le registre de chaque instance', async () => {
    // Deux instances ne doivent pas lever d'erreur « metric already registered ».
    expect(() => new MetricsService()).not.toThrow();
  });
});

describe('MetricsTokenGuard', () => {
  const env = { ...process.env };
  const guard = new MetricsTokenGuard();

  afterEach(() => {
    process.env = { ...env };
  });

  it('autorise sans token en dev', () => {
    delete process.env.METRICS_TOKEN;
    process.env.NODE_ENV = 'development';
    expect(guard.canActivate(contextWithAuth())).toBe(true);
  });

  it('refuse sans token configuré en production', () => {
    delete process.env.METRICS_TOKEN;
    process.env.NODE_ENV = 'production';
    expect(() => guard.canActivate(contextWithAuth())).toThrow(UnauthorizedException);
  });

  it('refuse un token trop court en production, même correctement fourni', () => {
    process.env.NODE_ENV = 'production';
    process.env.METRICS_TOKEN = 'court';
    expect(() => guard.canActivate(contextWithAuth('Bearer court'))).toThrow(UnauthorizedException);
    process.env.METRICS_TOKEN = 'a'.repeat(32);
    expect(guard.canActivate(contextWithAuth(`Bearer ${'a'.repeat(32)}`))).toBe(true);
    expect(() => guard.canActivate(contextWithAuth(`Bearer ${'a'.repeat(31)}`))).toThrow(UnauthorizedException);
  });

  it('exige le bon bearer token quand METRICS_TOKEN est défini', () => {
    process.env.METRICS_TOKEN = 'secret-token';
    expect(guard.canActivate(contextWithAuth('Bearer secret-token'))).toBe(true);
    expect(() => guard.canActivate(contextWithAuth('Bearer wrong'))).toThrow(UnauthorizedException);
    expect(() => guard.canActivate(contextWithAuth())).toThrow(UnauthorizedException);
  });
});
