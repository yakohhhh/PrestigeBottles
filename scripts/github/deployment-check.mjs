import { readFileSync, appendFileSync } from 'node:fs';
import { setTimeout } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';

export function deploymentUrl(raw) {
  const url = new URL(raw);
  if (url.protocol !== 'https:' || !url.hostname.endsWith('.vercel.app') || url.username || url.password || url.port) {
    throw new Error('Expected a HTTPS Vercel deployment URL (*.vercel.app).');
  }
  return new URL(url.origin);
}

export async function probeDeployment(initial, fetcher = fetch) {
  let url = new URL(initial);
  for (let redirects = 0; redirects <= 5; redirects++) {
    const response = await fetcher(url.href, { signal: AbortSignal.timeout(15_000), redirect: 'manual' });
    if (response.ok) return { accessible: true, url: url.href };
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get('location');
      if (!location) throw new Error('Deployment redirect has no Location header.');
      const target = new URL(location, url);
      if (target.protocol === 'https:' && target.hostname === 'vercel.com' &&
          !target.port && !target.username && !target.password && target.pathname === '/sso-api') {
        return { accessible: false, reason: 'Vercel Authentication' };
      }
      if (target.origin !== new URL(initial).origin || target.username || target.password) {
        throw new Error('Deployment redirected outside its origin.');
      }
      url = target;
      continue;
    }
    throw new Error(`Deployment returned HTTP ${response.status}.`);
  }
  throw new Error('Deployment exceeded five redirects.');
}

/** Domaine public de production (`PRODUCTION_URL`) : HTTPS, sans identifiants ni port ; null si absent. */
export function productionUrl(raw) {
  if (!raw) return null;
  const url = new URL(raw.includes('://') ? raw : `https://${raw}`);
  if (url.protocol !== 'https:' || url.username || url.password || url.port) {
    throw new Error('Expected PRODUCTION_URL to be an HTTPS origin without credentials or port.');
  }
  return new URL(url.origin);
}

/**
 * URL dont la santé HTTP est contrôlée : le déploiement lui-même ou, quand
 * Vercel Authentication protège un déploiement de production, le domaine
 * public de production. Échec seulement si aucun des deux n'est accessible.
 */
export async function healthTarget({ deployment, environment, production, fetcher = fetch }) {
  const direct = await probeDeployment(deployment, fetcher);
  if (direct.accessible || environment === 'Preview') return { ...direct, fallback: false };
  if (!production) {
    throw new Error('Production deployment requires Vercel Authentication and PRODUCTION_URL is not set; HTTP health could not be verified.');
  }
  const fallback = await probeDeployment(production, fetcher);
  if (!fallback.accessible) {
    throw new Error('Production deployment and PRODUCTION_URL both require Vercel Authentication; HTTP health could not be verified.');
  }
  return { ...fallback, fallback: true };
}

/** La production doit persister en base : `databaseConfigured: true` et stockage `supabase`, jamais la mémoire d'instance. */
export async function checkPersistentStorage(origin, fetcher = fetch) {
  const url = new URL('/backend-api/market/overview', origin);
  const response = await fetcher(url.href, { signal: AbortSignal.timeout(15_000), redirect: 'manual', headers: { accept: 'application/json' } });
  if (!response.ok) throw new Error(`Market overview returned HTTP ${response.status}.`);
  const body = await response.json();
  if (body?.databaseConfigured !== true || body?.storage !== 'supabase') {
    throw new Error(`Production storage is not persistent (databaseConfigured: ${body?.databaseConfigured}, storage: ${body?.storage}); configure Supabase.`);
  }
  return { storage: body.storage };
}

async function main() {
  const event = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH));
  const status = event.deployment_status;
  const deployment = event.deployment;
  const url = deploymentUrl(status.environment_url || status.target_url);
  const isProduction = status.environment !== 'Preview';
  const production = isProduction ? productionUrl(process.env.PRODUCTION_URL) : null;
  const summary = (text) => {
    if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, text);
  };
  summary(`### Vercel ${status.environment}\n\n- Commit: ${deployment.sha}\n- Deployment creator: ${deployment.creator.login}\n- URL: ${url.origin}\n`);
  for (let attempt = 0; attempt < 6; attempt++) {
    try {
      const target = await healthTarget({ deployment: url, environment: status.environment, production });
      if (!target.accessible) {
        appendFileSync(process.env.GITHUB_OUTPUT, 'accessible=false\n');
        summary('\n**Preview privée : contrôles HTTP applicatifs et Lighthouse distant non exécutés.** Vercel Authentication a été détectée. Lighthouse audite le build de production dans le job Build de la CI.\n');
        console.log('::notice::Private preview detected. Remote audit skipped; see production-build Lighthouse reports in CI.');
        return;
      }
      const origin = new URL(target.url).origin;
      if (target.fallback) summary(`\nDéploiement protégé par Vercel Authentication : contrôles exécutés sur le domaine de production ${origin}.\n`);
      if (isProduction) {
        await checkPersistentStorage(origin);
        summary('\nStockage de production persistant (Supabase).\n');
      }
      appendFileSync(process.env.GITHUB_OUTPUT, `accessible=true\nurl=${origin}\n`);
      summary('\nContrôle HTTP de l’application réussi.\n');
      console.log(`Deployment healthy: ${origin}`);
      return;
    } catch (error) {
      if (attempt === 5) throw error;
      await setTimeout(5000);
    }
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => { console.error(error.message); process.exitCode = 1; });
}
