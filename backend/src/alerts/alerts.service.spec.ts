import { describe, expect, it } from 'vitest';
import { DEV_DEMO_USER_ID } from '../auth/constants';
import { BottlesService } from '../bottles/bottles.service';
import { MarketValuationService } from '../market/market-valuation.service';
import { LocalSnapshotSource } from '../market/sources/local-snapshot.source';
import { AlertsService } from './alerts.service';

async function makeService(emptyCellar = false) {
  const bottles = new BottlesService();
  if (emptyCellar) {
    for (const bottle of await bottles.getAllBottles(DEV_DEMO_USER_ID)) {
      await bottles.deleteBottle(bottle.id, DEV_DEMO_USER_ID);
    }
  }
  const market = new MarketValuationService([new LocalSnapshotSource()]);
  return { alerts: new AlertsService(bottles, market), bottles };
}

describe('AlertsService (#82)', () => {
  it('signale un pic de valeur quand le marché dépasse nettement la valeur en cave', async () => {
    const { alerts, bottles } = await makeService(true);
    // Petrus 2010 vaut ~3500 € au marché : acheté 2000 € => pic de valeur.
    await bottles.createBottle({
      nom: 'Petrus', appellation: 'Pomerol', region: 'Bordeaux', millesime: '2010',
      quantite: 1, valeurUnitaire: 2000, confiance: 95, liquidite: 90, tendance12m: 5,
    }, DEV_DEMO_USER_ID);

    const result = await alerts.getAlerts(DEV_DEMO_USER_ID);
    const peak = result.items.find((a) => a.type === 'pic-de-valeur');
    expect(peak).toBeDefined();
    expect(peak!.severity).toBe('opportunite');
    expect(peak!.message).toContain('%');
    expect(peak!.suggestedAction).toContain('marketplace');
  });

  it('alerte sur une fenêtre de dégustation dépassée (#79)', async () => {
    const { alerts, bottles } = await makeService(true);
    await bottles.createBottle({
      nom: 'Rosé de Provence', appellation: 'Provence', region: 'Provence', millesime: '2015',
      quantite: 3, valeurUnitaire: 15, confiance: 70, liquidite: 40, tendance12m: 0,
    }, DEV_DEMO_USER_ID);

    const result = await alerts.getAlerts(DEV_DEMO_USER_ID);
    const alert = result.items.find((a) => a.type === 'apogee-depassee');
    expect(alert).toBeDefined();
    expect(alert!.severity).toBe('attention');
  });

  it('alerte sur une tendance baissière', async () => {
    const { alerts, bottles } = await makeService(true);
    await bottles.createBottle({
      nom: 'Vin En Baisse', appellation: 'Chinon', region: 'Loire', millesime: '2018',
      quantite: 2, valeurUnitaire: 30, confiance: 70, liquidite: 80, tendance12m: -4,
    }, DEV_DEMO_USER_ID);

    const result = await alerts.getAlerts(DEV_DEMO_USER_ID);
    const alert = result.items.find((a) => a.type === 'tendance-baissiere');
    expect(alert).toBeDefined();
    expect(alert!.message).toContain('-4');
    expect(alert!.suggestedAction).toContain('Vendre');
  });

  it('remonte les incohérences (#73) en priorité critique', async () => {
    const { alerts, bottles } = await makeService(true);
    await bottles.createBottle({
      nom: 'Petrus', appellation: 'Pomerol', region: 'Bourgogne', millesime: '2010',
      quantite: 1, valeurUnitaire: 3450, confiance: 90, liquidite: 80, tendance12m: 5,
    }, DEV_DEMO_USER_ID);

    const result = await alerts.getAlerts(DEV_DEMO_USER_ID);
    expect(result.items[0].type).toBe('incoherence');
    expect(result.items[0].severity).toBe('critique');
    expect(result.summary.critique).toBeGreaterThanOrEqual(1);
  });

  it('trie par sévérité et fournit un résumé cohérent', async () => {
    const { alerts } = await makeService();
    const result = await alerts.getAlerts(DEV_DEMO_USER_ID);

    const order = { critique: 0, opportunite: 1, attention: 2, info: 3 } as const;
    for (let i = 1; i < result.items.length; i++) {
      expect(order[result.items[i - 1].severity]).toBeLessThanOrEqual(order[result.items[i].severity]);
    }
    const totalSummary =
      result.summary.critique + result.summary.opportunite + result.summary.attention + result.summary.info;
    expect(totalSummary).toBe(result.items.length);
  });
});
