import { FAITS_PUBLICS, FAITS_PUBLICS_VERSION, type FaitPublic } from '../faits-publics.data';
import { BudgetExceededError, safeErrorMessage } from '../http';
import { parseTemplateJson } from '../import-template';
import { FICHES_LEGALITE } from '../legalite/fiches.data';
import { verifierSource, type FicheLegalite } from '../legalite/legalite';
import { isoDay } from '../normalize';
import { sourceDefinition } from '../registry';
import type { ConnectorOutput, FxRateRecord, MarketConnector, RawObservation, SyncContext } from '../types';
import { FrankfurterClient } from './frankfurter.connector';

export const FAITS_PUBLICS_SOURCE_ID = 'faits-publics';

/** La série de taux commence 7 jours avant la première date : week-ends et jours fériés couverts. */
const FX_LOOKBACK_DAYS = 7;
const DAY_MS = 86_400_000;

export interface FxSeriesWindow {
  start: string;
  end: string;
  symbols: string[];
}

/**
 * Plages de taux BCE à demander pour des observations : une par année civile
 * portant des prix en devise étrangère, de 7 jours avant la première date à
 * la dernière, avec les devises de cette année-là.
 */
export function fxSeriesWindows(observations: Pick<RawObservation, 'currency' | 'observedAt'>[]): FxSeriesWindow[] {
  const byYear = new Map<string, { first: string; last: string; symbols: Set<string> }>();
  for (const observation of observations) {
    const currency = observation.currency?.toUpperCase();
    const day = isoDay(observation.observedAt);
    if (!currency || currency === 'EUR' || !/^[A-Z]{3}$/.test(currency) || !day) continue;
    const year = day.slice(0, 4);
    const entry = byYear.get(year) ?? { first: day, last: day, symbols: new Set<string>() };
    if (day < entry.first) entry.first = day;
    if (day > entry.last) entry.last = day;
    entry.symbols.add(currency);
    byYear.set(year, entry);
  }
  return [...byYear.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([, entry]) => ({
      start: new Date(Date.parse(`${entry.first}T00:00:00Z`) - FX_LOOKBACK_DAYS * DAY_MS).toISOString().slice(0, 10),
      end: entry.last,
      symbols: [...entry.symbols].sort(),
    }));
}

/**
 * Source `faits-publics` : jeu de données versionné dans le code
 * (`faits-publics.data.ts`), des faits publiés relevés à la main avec l'URL
 * de leur page source (docs/donnees-faits-publics.md). Aucun appel aux sites
 * cités : seules les lignes relues en revue de code entrent dans le pipeline.
 *
 * Chaque ligne suit le gabarit d'import (`parseTemplateJson`, mêmes contrôles
 * qu'un import administrateur) ; la TVA déclarée et la référence de la page
 * source sont conservées dans l'observation (`includes_vat`, `raw`). Les taux
 * BCE des dates observées sont demandés en une requête par année plutôt
 * qu'une par date ; en cas d'échec, l'ingestion se replie sur la recherche
 * date par date.
 *
 * Légalité vérifiée à chaque synchronisation (#69, revue de #225) : une ligne
 * dont le site n'a pas, ce jour-là, de fiche `autorisé` valide (12 mois ; fiche
 * relue par un agent seul : jusqu'au 2026-12-31) est refusée
 * (`source_sans_fiche_valide`) et sort du jeu déclaré.
 *
 * La sortie déclare le jeu complet (`dataset`) : à chaque synchronisation, les
 * observations `faits-publics` dont la référence a quitté le jeu (ou dont la
 * fiche n'est plus valide) sont exclues des cotes et leurs millésimes
 * recalculés (`dataset-withdrawal.ts`).
 */
export class FaitsPublicsConnector implements MarketConnector {
  readonly id = FAITS_PUBLICS_SOURCE_ID;
  readonly phase = 'prix' as const;

  constructor(
    private readonly rows: readonly FaitPublic[] = FAITS_PUBLICS,
    private readonly version: string = FAITS_PUBLICS_VERSION,
    private readonly fiches: readonly FicheLegalite[] = FICHES_LEGALITE,
  ) {}

  isConfigured(): boolean {
    return true;
  }

  missingConfiguration(): string[] {
    return [];
  }

  async fetch(ctx: SyncContext): Promise<ConnectorOutput> {
    const source = sourceDefinition(this.id);
    const parsed = parseTemplateJson(this.rows as unknown, { allowedKinds: source?.produces, now: ctx.now() });
    // Fiche de légalité du site, à la date de la synchronisation.
    const day = isoDay(ctx.now()) ?? '';
    const legal = this.rows.map((row) => verifierSource(row.url, day, this.fiches));
    const refused: { reason: string; detail: string; line: number }[] = [];
    const allowed = parsed.observations.filter((observation) => {
      const verdict = legal[(observation.line ?? 0) - 1];
      if (verdict?.ok) return true;
      refused.push({ reason: 'source_sans_fiche_valide', detail: verdict && 'motif' in verdict ? verdict.motif : 'ligne inconnue', line: observation.line ?? 0 });
      return false;
    });
    const observations: RawObservation[] = allowed.map((observation) => {
      const row = this.rows[(observation.line ?? 0) - 1];
      return {
        ...observation,
        includesVat: typeof row?.includes_vat === 'boolean' ? row.includes_vat : null,
        raw: {
          jeu_de_donnees: this.version,
          source_title: row?.source_title ?? null,
          source_published_at: row?.source_published_at ?? null,
          frais_acheteur: row?.buyer_premium_basis ?? null,
          notes: row?.notes ?? null,
        },
      };
    });

    const fxRates: FxRateRecord[] = [];
    const warnings: string[] = [];
    const client = new FrankfurterClient({ fetch: ctx.fetch, sleep: ctx.sleep });
    for (const window of fxSeriesWindows(observations)) {
      try {
        fxRates.push(...(await client.series(window.start, window.end, window.symbols, ctx.deadline)));
      } catch (error) {
        if (error instanceof BudgetExceededError) throw error;
        warnings.push(`Taux BCE ${window.start}..${window.end} indisponibles, repli date par date : ${safeErrorMessage(error)}`);
      }
    }

    return {
      itemsFetched: parsed.total,
      observations,
      fxRates,
      rejected: [...parsed.errors.map((error) => ({ reason: 'ligne_invalide', detail: error.reason, line: error.line })), ...refused].sort(
        (a, b) => a.line - b.line,
      ),
      // Le jeu versionné est complet : une ligne qui en sort (légalité, ayant droit) est exclue en base.
      dataset: { externalRefs: this.rows.filter((_, index) => legal[index].ok).map((row) => row.external_ref), version: this.version },
      ...(warnings.length ? { warnings } : {}),
    };
  }
}
