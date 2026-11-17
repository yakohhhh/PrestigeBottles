import { Bottle } from '../shared/types';
import { regionLabel } from '../shared/regions';
import { APPELLATIONS, KNOWN_DOMAINS, WEAK_VINTAGES } from '../shared/wine-database';
import { normalizeWineName } from './sources/local-snapshot.source';

export type AuthenticitySeverity = 'critique' | 'avertissement';
export type AuthenticityVerdict = 'ok' | 'a-verifier' | 'suspect';

export interface AuthenticityFlag {
  code: string;
  severity: AuthenticitySeverity;
  message: string;
}

export interface AuthenticityResult {
  verdict: AuthenticityVerdict;
  /** 0 (aucun signal) à 100 (incohérences majeures). */
  riskScore: number;
  flags: AuthenticityFlag[];
}

const CRITICAL_WEIGHT = 40;
const WARNING_WEIGHT = 15;

/**
 * Règles de cohérence et signaux de risque (#73). Déterministe et explicable :
 * chaque signal porte un code, une sévérité et un message. Le verdict
 * `suspect` suspend la valorisation (pas de valeur "en dur" pour une bouteille
 * incohérente) et pénalise le score de confiance (#70).
 */
export function checkAuthenticity(
  bottle: Pick<Bottle, 'nom' | 'appellation' | 'region' | 'millesime' | 'valeurUnitaire'>,
  marketMidEur?: number | null,
): AuthenticityResult {
  const flags: AuthenticityFlag[] = [];
  const currentYear = new Date().getFullYear();

  // ── Millésime ──────────────────────────────────────────────────────────────
  if (bottle.millesime !== 'NV') {
    const vintage = Number(bottle.millesime);
    if (!Number.isInteger(vintage)) {
      flags.push({
        code: 'millesime-illisible',
        severity: 'critique',
        message: `Millésime "${bottle.millesime}" invalide`,
      });
    } else {
      if (vintage > currentYear) {
        flags.push({
          code: 'millesime-futur',
          severity: 'critique',
          message: `Millésime ${vintage} postérieur à l'année en cours (${currentYear})`,
        });
      }
      if (vintage < 1900 && vintage >= 1800) {
        flags.push({
          code: 'millesime-improbable',
          severity: 'avertissement',
          message: `Millésime ${vintage} extrêmement rare : à authentifier par un expert`,
        });
      }
      if (vintage < 1800) {
        flags.push({
          code: 'millesime-impossible',
          severity: 'critique',
          message: `Millésime ${vintage} impossible pour une bouteille commercialisable`,
        });
      }
    }
  } else if (bottle.region !== 'Champagne') {
    flags.push({
      code: 'nv-hors-champagne',
      severity: 'avertissement',
      message: 'Absence de millésime (NV) inhabituelle hors Champagne',
    });
  }

  // ── Domaine / appellation / région ─────────────────────────────────────────
  const normalized = normalizeWineName(bottle.nom);
  const knownDomain = Object.entries(KNOWN_DOMAINS).find(
    ([name]) =>
      normalizeWineName(name) === normalized ||
      normalized.includes(normalizeWineName(name)),
  );

  if (knownDomain) {
    const [domainName, data] = knownDomain;
    if (data.region !== bottle.region) {
      flags.push({
        code: 'region-incoherente',
        severity: 'critique',
        message: `${domainName} est un domaine de ${regionLabel(data.region)}, pas de ${regionLabel(bottle.region)}`,
      });
    }
    const appellationData = APPELLATIONS[bottle.appellation];
    if (appellationData && appellationData.region !== data.region) {
      flags.push({
        code: 'appellation-incoherente',
        severity: 'critique',
        message: `Appellation ${bottle.appellation} (${regionLabel(appellationData.region)}) incompatible avec ${domainName} (${regionLabel(data.region)})`,
      });
    }
    // Pattern de faux connu : les grands domaines très contrefaits sur des
    // millésimes faibles vendus au prix des grandes années.
    const vintage = Number(bottle.millesime);
    if (
      Number.isInteger(vintage) &&
      WEAK_VINTAGES.includes(vintage) &&
      marketMidEur != null &&
      bottle.valeurUnitaire > marketMidEur * 1.5
    ) {
      flags.push({
        code: 'millesime-faible-surcote',
        severity: 'avertissement',
        message: `${vintage} est un millésime faible : un prix élevé est un signal de contrefaçon connu`,
      });
    }
  }

  // ── Prix aberrant vs comparables (#69) ─────────────────────────────────────
  if (marketMidEur != null && marketMidEur > 0 && bottle.valeurUnitaire > 0) {
    const ratio = bottle.valeurUnitaire / marketMidEur;
    if (ratio >= 3) {
      flags.push({
        code: 'prix-aberrant-haut',
        severity: 'avertissement',
        message: `Valeur déclarée ${bottle.valeurUnitaire} € ≈ ${ratio.toFixed(1)}× le marché (${Math.round(marketMidEur)} €)`,
      });
    } else if (ratio <= 0.25) {
      flags.push({
        code: 'prix-aberrant-bas',
        severity: 'avertissement',
        message: `Valeur déclarée ${bottle.valeurUnitaire} € très inférieure au marché (${Math.round(marketMidEur)} €) : provenance à vérifier`,
      });
    }
  }

  const riskScore = Math.min(
    100,
    flags.reduce(
      (sum, flag) => sum + (flag.severity === 'critique' ? CRITICAL_WEIGHT : WARNING_WEIGHT),
      0,
    ),
  );

  const verdict: AuthenticityVerdict = flags.some((f) => f.severity === 'critique')
    ? 'suspect'
    : riskScore >= WARNING_WEIGHT
      ? 'a-verifier'
      : 'ok';

  return { verdict, riskScore, flags };
}
