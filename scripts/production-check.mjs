#!/usr/bin/env node
// Contrôle horaire de la production (#161) : santé, stockage des données, fraîcheur de la
// synchronisation, sources en échec, en-têtes de sécurité. Sortie 1 + message d'alerte si un point est rouge.
// Usage : PRODUCTION_URL=https://… [ALERT_WEBHOOK_URL=…] node scripts/production-check.mjs
//         node scripts/production-check.mjs --notify "texte"   (alerte libre, pour les workflows)
import { fileURLToPath } from 'node:url';

export const MAX_SYNC_AGE_HOURS = 48;
export const MAX_SOURCE_FAILURES = 2;
const REQUIRED_HEADERS = ['content-security-policy', 'strict-transport-security', 'x-content-type-options', 'x-frame-options', 'referrer-policy'];

/** Problèmes d'une production à partir de ce qu'elle a répondu ; liste vide : tout va bien. */
export function evaluateProduction({ health, overview, headers, now = Date.now() }) {
  const problems = [];
  if (health?.status !== 'ok') problems.push(`santé : réponse inattendue (${JSON.stringify(health)?.slice(0, 80)})`);
  if (!overview) {
    problems.push('market/overview : aucune réponse exploitable');
  } else {
    if (overview.storage !== 'supabase') problems.push(`stockage « ${overview.storage} » au lieu de « supabase » : les données seront perdues au redémarrage`);
    if (!(overview.totals?.observations > 0)) problems.push('aucune observation de marché');
    const syncs = (overview.sources ?? []).map((s) => Date.parse(s.lastSyncAt)).filter(Number.isFinite);
    const last = Math.max(...syncs);
    if (!syncs.length) problems.push('aucune synchronisation enregistrée');
    else if (now - last > MAX_SYNC_AGE_HOURS * 3_600_000) problems.push(`dernière synchronisation il y a plus de ${MAX_SYNC_AGE_HOURS} h (${new Date(last).toISOString()})`);
    for (const source of overview.sources ?? []) {
      if ((source.consecutiveFailures ?? 0) >= MAX_SOURCE_FAILURES) problems.push(`source « ${source.id} » : ${source.consecutiveFailures} échecs de suite`);
    }
  }
  for (const name of REQUIRED_HEADERS) if (!headers?.get?.(name)) problems.push(`en-tête ${name} absent de la page d'accueil`);
  return problems;
}

async function getJson(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new Error(`${url} : HTTP ${response.status}`);
  return response.json();
}

/** Envoie l'alerte au canal d'équipe ; sans secret, l'échec du workflow reste le seul signal. */
export async function notify(text, webhook = process.env.ALERT_WEBHOOK_URL) {
  if (!webhook) return console.warn('ALERT_WEBHOOK_URL absent : aucune notification envoyée.');
  // `text` : Slack et Mattermost ; `content` : Discord.
  const response = await fetch(webhook, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text, content: text }), signal: AbortSignal.timeout(15_000) });
  if (!response.ok) console.warn(`Notification refusée : HTTP ${response.status}`);
}

async function main() {
  const flag = process.argv.indexOf('--notify');
  if (flag > 0) return notify(process.argv[flag + 1] ?? '');
  const base = (process.env.PRODUCTION_URL ?? '').replace(/\/+$/, '');
  if (!/^https:\/\//.test(base)) {
    console.log('::notice::Variable de dépôt PRODUCTION_URL absente : contrôle ignoré.');
    return;
  }
  const attempt = async () => {
    const [health, overview, page] = await Promise.all([getJson(`${base}/backend-api/health`), getJson(`${base}/backend-api/market/overview`), fetch(base, { signal: AbortSignal.timeout(30_000) })]);
    return evaluateProduction({ health, overview, headers: page.headers });
  };
  let problems;
  try {
    problems = await attempt();
  } catch (error) {
    problems = [`production injoignable : ${error instanceof Error ? error.message : error}`];
  }
  if (!problems.length) return console.log('Production : tout est vert.');
  const message = `Production ${base} : ${problems.length} problème(s)\n- ${problems.join('\n- ')}`;
  console.error(message);
  await notify(message);
  process.exitCode = 1;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
