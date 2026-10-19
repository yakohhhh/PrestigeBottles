/**
 * Synchronisation planifiée des données de marché (Vercel Cron, ou pg_cron +
 * pg_net, voir docs/market-data.md) : `Authorization: Bearer ${CRON_SECRET}`.
 * Exécute les sources dues dans le budget `MARKET_SYNC_BUDGET_MS` (50 s par
 * défaut) puis recalcule synthèses et indices. Réponse : SyncRunSummary[].
 */
import 'reflect-metadata';
import { NextRequest } from 'next/server';
import { authorizeCron } from '@/backend/src/market-data/cron-auth';
import { getMarketDataServices } from '@/backend/src/market-data/create-services';
import { apiError, apiJson } from '@/lib/server/market-routes';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function GET(request: NextRequest) {
  const auth = authorizeCron(
    request.headers.get('authorization'),
    Reflect.get(process.env, 'CRON_SECRET') as string | undefined,
    process.env.NODE_ENV === 'production',
  );
  if (!auth.ok) return apiJson({ statusCode: auth.status, message: auth.message }, auth.status);
  try {
    return apiJson(await getMarketDataServices().sync.runDue({ triggeredBy: 'cron' }));
  } catch (error) {
    return apiError(error);
  }
}
