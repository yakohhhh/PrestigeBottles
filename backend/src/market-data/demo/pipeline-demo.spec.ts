import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { runPipelineDemo, type FxSnapshot, type OpenPricesSnapshot } from './pipeline-demo';
import { renderPipelineReport } from './pipeline-report';

const DEMO_DIR = resolve(__dirname, '../../../../docs/demo');

function latest(prefix: string): string {
  const names = readdirSync(join(DEMO_DIR, 'donnees')).filter((n) => n.startsWith(prefix) && n.endsWith('.json')).sort();
  return join(DEMO_DIR, 'donnees', names[names.length - 1]);
}

const openPrices = JSON.parse(readFileSync(latest('open-prices-instantane-'), 'utf8')) as OpenPricesSnapshot;
const fx = JSON.parse(readFileSync(latest('taux-bce-instantane-'), 'utf8')) as FxSnapshot;

function run(clock: () => number) {
  return runPipelineDemo({ mode: 'instantane', openPrices, fx, now: new Date(openPrices.capturedAt), clock });
}

afterEach(() => vi.restoreAllMocks());

describe('démonstration du pipeline sur l’instantané Open Prices', () => {
  it('est déterministe : deux exécutions donnent le même rapport (JSON et Markdown), sans réseau', async () => {
    const network = vi.spyOn(globalThis, 'fetch');
    let t = 0;
    const first = await run(() => (t += 0.5));
    const second = await run(() => 0);
    expect(network).not.toHaveBeenCalled();
    expect(JSON.stringify(second.report)).toBe(JSON.stringify(first.report));
    expect(renderPipelineReport(second.report)).toBe(renderPipelineReport(first.report));
    // Seules les durées dépendent de l'horloge.
    expect(first.durations.totalMs).toBeGreaterThan(0);
    expect(second.durations.totalMs).toBe(0);
    expect(first.report.input.unrecordedRequests).toEqual([]);
  });

  it('rejoue exactement les requêtes du connecteur et ne crée aucun doublon au rejeu', async () => {
    const { report } = await run(() => 0);
    expect(report.input.requests).toBe(openPrices.requests.length);
    expect(report.input.itemsReceived).toBe(openPrices.itemCount);
    const [, prices, replay] = report.runs;
    expect(prices.itemsFetched).toBe(openPrices.itemCount);
    expect(prices.itemsInserted).toBeGreaterThan(0);
    // Rejeu à l'identique : chaque prix est reconnu (même empreinte), rien n'est réécrit.
    expect(replay).toMatchObject({ itemsInserted: 0, itemsUpdated: 0 });
    expect(replay.steps.find((step) => step.name === 'stockage')!.details).toMatchObject({ inchangees: prices.itemsInserted });
    // Chaque prix reçu a une issue : écrit ou refusé avec un motif.
    expect(prices.itemsInserted + prices.itemsRejected).toBe(prices.itemsFetched);
  });

  it('le rapport versionné (docs/demo/rapport-pipeline.json) correspond au code et à l’instantané', async () => {
    const { report } = await run(() => 0);
    const committed = JSON.parse(readFileSync(join(DEMO_DIR, 'rapport-pipeline.json'), 'utf8'));
    // En cas d'écart : relancer `npm run demo:pipeline` et versionner le rapport régénéré.
    expect(report).toEqual(committed);
    expect(readFileSync(join(DEMO_DIR, 'rapport-pipeline.md'), 'utf8')).toBe(renderPipelineReport(report));
  });
});
