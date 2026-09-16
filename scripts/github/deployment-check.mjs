import { readFileSync, appendFileSync } from 'node:fs';
import { setTimeout } from 'node:timers/promises';

const event = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH));
const status = event.deployment_status;
const deployment = event.deployment;
const raw = status.environment_url || status.target_url;
const url = new URL(raw);
if (url.protocol !== 'https:' || !url.hostname.endsWith('.vercel.app') || url.username || url.password || url.port) {
  throw new Error('Expected a HTTPS Vercel deployment URL (*.vercel.app).');
}
appendFileSync(process.env.GITHUB_OUTPUT, `url=${url.origin}\n`);
if (process.env.GITHUB_STEP_SUMMARY) {
  appendFileSync(process.env.GITHUB_STEP_SUMMARY,
    `### Vercel ${status.environment}\n\n- Commit: ${deployment.sha}\n- Deployment creator: ${deployment.creator.login}\n- URL: ${url.origin}\n`);
}
for (let attempt = 0; attempt < 6; attempt++) {
  try {
    const response = await fetch(url.origin, { signal: AbortSignal.timeout(15_000), redirect: 'error' });
    if (!response.ok) throw new Error(`Deployment returned HTTP ${response.status}; protected previews require a Vercel protection configuration.`);
    console.log(`Deployment healthy: ${url.origin}`);
    break;
  } catch (error) {
    if (attempt === 5) throw error;
    await setTimeout(5000);
  }
}
