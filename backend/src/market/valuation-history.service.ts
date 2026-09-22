import { Injectable } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { MarketValuation, ValuationQuery } from './market-valuation.service';

/** Version archivée d'une valorisation (#72) : auditable et rejouable. */
export interface ValuationVersion {
  version: number;
  bottleId: string;
  /** Première émission de cette version. */
  recordedAt: string;
  /** Dernière fois que cette version a été recalculée à l'identique. */
  lastConfirmedAt: string;
  /** Empreinte SHA-256 des entrées (vin, millésime, appellation, état). */
  inputsHash: string;
  evidenceHash: string;
  basis: MarketValuation['basis'];
  estimatedLow: number;
  estimatedMid: number;
  estimatedHigh: number;
  conditionMultiplier: number;
  sources: string[];
  /** Références des comparables utilisés (auditables auprès des sources). */
  comparableRefs: string[];
  fallbackReason?: string;
}

function hashInputs(query: ValuationQuery): string {
  const payload = JSON.stringify({
    nom: query.nom.trim().toLowerCase(),
    millesime: query.millesime,
    appellation: query.appellation ?? null,
    detectedQuality: query.detectedQuality ?? null,
    condition: query.condition ?? null,
  });
  return createHash('sha256').update(payload).digest('hex');
}

/**
 * Historique versionné des valorisations (#72). Une nouvelle version n'est
 * créée que si les entrées OU le résultat changent (nouvelles ingestions de
 * comparables, état modifié...) ; un recalcul identique confirme la version
 * courante au lieu de dupliquer.
 */
@Injectable()
export class ValuationHistoryService {
  private readonly history = new Map<string, ValuationVersion[]>();

  record(bottleId: string, query: ValuationQuery, valuation: MarketValuation): ValuationVersion {
    const inputsHash = hashInputs(query);
    const evidenceHash = createHash('sha256').update(JSON.stringify({
      comparables: [...valuation.comparablesUsed].sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))),
      sources: [...valuation.sources].sort(), condition: valuation.conditionImpact,
      stats: valuation.stats, fallbackReason: valuation.fallbackReason ?? null,
    })).digest('hex');
    const versions = this.history.get(bottleId) ?? [];
    const latest = versions[versions.length - 1];
    const now = new Date().toISOString();

    const sameAsLatest =
      latest &&
      latest.inputsHash === inputsHash &&
      latest.evidenceHash === evidenceHash &&
      latest.estimatedMid === valuation.estimatedMid &&
      latest.estimatedLow === valuation.estimatedLow &&
      latest.estimatedHigh === valuation.estimatedHigh &&
      latest.basis === valuation.basis;

    if (sameAsLatest) {
      latest.lastConfirmedAt = now;
      return latest;
    }

    const version: ValuationVersion = {
      version: (latest?.version ?? 0) + 1,
      bottleId,
      recordedAt: now,
      lastConfirmedAt: now,
      inputsHash,
      evidenceHash,
      basis: valuation.basis,
      estimatedLow: valuation.estimatedLow,
      estimatedMid: valuation.estimatedMid,
      estimatedHigh: valuation.estimatedHigh,
      conditionMultiplier: valuation.conditionImpact.multiplier,
      sources: [...valuation.sources],
      comparableRefs: valuation.comparablesUsed
        .map((c) => c.reference ?? `${c.source}@${c.saleDate}`)
        .sort(),
      fallbackReason: valuation.fallbackReason,
    };

    versions.push(version);
    this.history.set(bottleId, versions);
    return version;
  }

  getHistory(bottleId: string): ValuationVersion[] {
    return [...(this.history.get(bottleId) ?? [])];
  }
}
