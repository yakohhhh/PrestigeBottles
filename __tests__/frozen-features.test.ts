// @vitest-environment node
import 'reflect-metadata';
import { NotFoundException } from '@nestjs/common';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { isFeatureEnabled, isFrozenApiPath, isFrozenPage } from '@/lib/features';
import { GET as handle } from '@/app/api/embedded/[...path]/route';
import { AiController } from '@/backend/src/ai/ai.controller';

/** #210 : modules gelés (marketplace, panier, entrepôts, requêtes IA) désactivés en production ; rapports et récit de succession (#189). */
afterEach(() => vi.unstubAllEnvs());

const production = () => vi.stubEnv('NODE_ENV', 'production');

describe('drapeaux des modules gelés', () => {
  it('sont actifs hors production, coupés en production, réactivables', () => {
    expect(isFeatureEnabled('marketplace')).toBe(true);
    production();
    expect(isFeatureEnabled('marketplace')).toBe(false);
    vi.stubEnv('NEXT_PUBLIC_ENABLE_FROZEN_FEATURES', '1');
    expect(isFeatureEnabled('marketplace')).toBe(true);
  });

  it('ciblent les seules routes et pages gelées', () => {
    production();
    for (const path of ['listings', 'listings/mine', 'cart', 'cart/merge', 'storage/warehouses', 'ai/query', 'reports', 'reports/r1/certify', 'ai/reports/1/succession-narrative']) {
      expect(isFrozenApiPath(path), path).toBe(true);
    }
    // Le catalogue reste ouvert.
    for (const path of ['products', 'listingsx', 'reportsx', 'bottles', 'health', 'account/export']) {
      expect(isFrozenApiPath(path), path).toBe(false);
    }
    for (const page of ['/dashboard/marketplace', '/dashboard/checkout', '/cart', '/dashboard/reports']) expect(isFrozenPage(page), page).toBe(true);
    for (const page of ['/dashboard', '/products', '/cartes']) expect(isFrozenPage(page), page).toBe(false);
  });
});

async function embedded(path: string, method = 'GET') {
  return handle(new NextRequest(`http://localhost/api/embedded/${path}`, { method }), { params: Promise.resolve({ path: path.split('/') }) });
}

describe('API des modules gelés en production', () => {
  it('backend embarqué : 404 comme une route inexistante', async () => {
    vi.stubEnv('EMBEDDED_BACKEND', '1');
    production();
    for (const [path, method] of [['listings', 'GET'], ['listings', 'POST'], ['cart', 'PUT'], ['storage/warehouses', 'GET'], ['ai/query', 'POST'], ['reports', 'POST'], ['reports/r1', 'GET'], ['ai/reports/r1/succession-narrative', 'GET']]) {
      const response = await embedded(path, method);
      expect(response.status, `${method} ${path}`).toBe(404);
      expect(await response.json()).toEqual({
        statusCode: 404,
        code: 'route-introuvable',
        params: { methode: method, chemin: `/api/${path}` },
        message: `Cannot ${method} /api/${path}`,
      });
    }
  });

  it('Nest : modules non montés en production, montés sinon', async () => {
    // Chemin non littéral : le typecheck racine ne suit pas app.module (types Multer propres au backend).
    const appModulePath = '@/backend/src/app.module';
    const mounted = async () => {
      vi.resetModules();
      const { AppModule } = await import(/* @vite-ignore */ appModulePath);
      const modules = Reflect.getMetadata('imports', AppModule) as { name: string }[];
      const reports = modules.find((module) => module.name === 'ReportsModule')!;
      const reportRoutes = (Reflect.getMetadata('controllers', reports) as { name: string }[]).map((controller) => controller.name);
      return { names: modules.map((module) => module.name), reportRoutes };
    };
    const before = await mounted();
    expect(before.names).toEqual(expect.arrayContaining(['ListingsModule', 'CartModule', 'StorageModule', 'AiModule']));
    expect(before.reportRoutes).toEqual(['ReportsController']);
    production();
    vi.stubEnv('AUTH_SECRET', 'x'.repeat(64));
    const { names, reportRoutes } = await mounted();
    expect(names).not.toEqual(expect.arrayContaining(['ListingsModule']));
    expect(names).not.toContain('CartModule');
    expect(names).not.toContain('StorageModule');
    expect(names).toContain('AiModule');
    // Rapports (#189) : service gardé pour l'export et la suppression de compte, routes non montées.
    expect(names).toContain('ReportsModule');
    expect(reportRoutes).toEqual([]);
  });

  it('Nest : ai/query répond 404 en production', async () => {
    const nlQuery = { execute: vi.fn() };
    const controller = new AiController(nlQuery as never, {} as never, {} as never);
    const request = { user: { id: 'u1' } } as never;
    production();
    await expect(controller.query({ question: 'Que boire ?' }, request)).rejects.toBeInstanceOf(NotFoundException);
    expect(nlQuery.execute).not.toHaveBeenCalled();
  });

  it('Nest : le récit de succession répond 404 en production (#189)', async () => {
    const reports = { getReport: vi.fn() };
    const narrative = { generate: vi.fn() };
    const controller = new AiController({} as never, narrative as never, reports as never);
    production();
    await expect(controller.getSuccessionNarrative('r1', { user: { id: 'u1' } } as never)).rejects.toBeInstanceOf(NotFoundException);
    expect(reports.getReport).not.toHaveBeenCalled();
  });
});
