import { eligibilityRejection } from '../shared/eligibility';
import { normalizeCanonical, toCanonical, validateCanonical, type CanonicalObservation } from './canonical';
import type { PipelineStepSummary } from './contract';
import { FrankfurterClient } from './connectors/frankfurter.connector';
import type { DatasetWithdrawalReport } from './dataset-withdrawal';
import { dedupKey } from './dedup';
import { FxService } from './fx';
import { WineMatcher } from './matcher';
import { parseVintage, round2 } from './normalize';
import { defaultClock, PipelineJournal, type Clock } from './pipeline-journal';
import { ReferenceWriter, type ReferenceReport } from './reference';
import type { MarketStore, ObservationInsert } from './store';
import type { ConnectorOutput, RawObservation } from './types';

/** Motifs de refus comptés dans `sync_runs.rejection_reasons`. */
export type RejectionReason =
  | 'ligne_invalide'
  | 'millesime_invalide'
  | 'date_invalide'
  | 'devise_invalide'
  | 'taux_change_indisponible'
  | 'spiritueux'
  | 'prix_invalide'
  | 'prix_inferieur_seuil'
  | 'vin_non_apparie'
  | string;

export interface IngestOptions {
  sourceId: string;
  runId: string | null;
  now?: Date;
  /**
   * Autorise la création producteur + vin pour une ligne non appariée qui
   * porte un producteur et un type de vin (imports administrateur, flux
   * licenciés au format modèle). Jamais pour les annonces / agrégateurs.
   */
  allowCreateWines?: boolean;
  /** Durée de la collecte (étape `import`), mesurée par l'appelant. */
  importDurationMs?: number;
}

export interface IngestReport {
  fetched: number;
  inserted: number;
  updated: number;
  rejected: number;
  reasons: Record<string, number>;
  /** Refus rattachés à une ligne d'import (1 = première ligne de données). */
  lineErrors: { line: number; reason: string }[];
  affectedVintageIds: string[];
  fxRatesStored: number;
  criticScoresUpdated: number;
  reference: ReferenceReport | null;
  /** Journal par étape (import → journalisation), persisté dans `sync_runs.steps`. */
  steps: PipelineStepSummary[];
  /** Alignement sur le jeu complet de la source (`ConnectorOutput.dataset`), sinon null. */
  dataset: DatasetWithdrawalReport | null;
}

const AUCTION_KINDS = new Set(['enchere_marteau', 'enchere_frais_inclus']);

/** Observation suivie d'étape en étape : brute (clé de déduplication, audit) et canonique. */
interface PipelineItem {
  raw: RawObservation;
  canonical: CanonicalObservation;
  wineVintageId?: string;
  confidence?: number;
  method?: string;
}

/**
 * Pipeline d'ingestion, en étapes explicites et journalisées
 * (docs/pipeline-donnees.md) :
 * 1. import (collecte par le connecteur, mesurée par l'appelant) ;
 * 2. nettoyage : `toCanonical()` puis `validateCanonical()` ;
 * 3. normalisation : change BCE, équivalent 75 cl, prix net comparable, seuil de 50 € ;
 * 4. rapprochement au référentiel (et écriture du référentiel / des notes) ;
 * 5. dédoublonnage (`dedup_key`) ;
 * 6. stockage par lots `on conflict (dedup_key)` ;
 * 7. journalisation (compteurs et motifs consolidés).
 */
export class MarketIngestionService {
  constructor(
    private readonly store: MarketStore,
    private readonly frankfurter: FrankfurterClient = new FrankfurterClient(),
    private readonly clock: Clock = defaultClock,
  ) {}

  async ingest(output: ConnectorOutput, options: IngestOptions): Promise<IngestReport> {
    const now = options.now ?? new Date();
    const journal = new PipelineJournal(this.clock);
    const report: IngestReport = {
      fetched: output.itemsFetched,
      inserted: 0,
      updated: 0,
      rejected: 0,
      reasons: {},
      lineErrors: [],
      affectedVintageIds: [],
      fxRatesStored: 0,
      criticScoresUpdated: 0,
      reference: null,
      steps: [],
      dataset: null,
    };
    const reject = (step: Parameters<PipelineJournal['reject']>[0], reason: RejectionReason, line?: number | null, detail?: string, count = 1) => {
      report.rejected += count;
      report.reasons[reason] = (report.reasons[reason] ?? 0) + count;
      journal.reject(step, reason, count);
      if (line !== undefined && line !== null) report.lineErrors.push({ line, reason: detail ?? reason });
    };

    // ── 1. Import ────────────────────────────────────────────────────────────
    const observations = output.observations ?? [];
    journal.count('import', output.itemsFetched, observations.length);
    journal.addDuration('import', options.importDurationMs ?? 0);
    for (const item of output.rejected ?? []) reject('import', item.reason, item.line, item.detail);
    journal.detail('import', 'taux_de_change', output.fxRates?.length ?? 0);
    journal.detail('import', 'producteurs', output.producers?.length ?? 0);
    journal.detail('import', 'vins', output.wines?.length ?? 0);
    journal.detail('import', 'produits_code_barres', output.barcodeProducts?.length ?? 0);
    journal.detail('import', 'notes_critiques', output.criticScores?.length ?? 0);

    if (output.fxRates?.length) {
      report.fxRatesStored = await journal.time('stockage', () => this.store.upsertFxRates(output.fxRates!));
      journal.detail('stockage', 'taux_de_change', report.fxRatesStored);
    }

    const needsIndex = Boolean(
      output.producers?.length || output.wines?.length || output.barcodeProducts?.length || output.criticScores?.length || observations.length,
    );
    if (!needsIndex) return this.finish(report, journal, observations.length, output, options);

    // ── 4a. Rapprochement : index, référentiel, produits à code-barres ──────
    const { matcher, writer } = await journal.time('rapprochement', async () => {
      const index = await this.store.loadWineIndex();
      const wineMatcher = new WineMatcher(index, (query, limit) => this.store.searchWines(query, limit));
      return { matcher: wineMatcher, writer: new ReferenceWriter(this.store, wineMatcher, index.map((entry) => entry.slug)) };
    });
    const ensureVintage = (wineId: string, vintage: string) => this.store.ensureVintage(wineId, vintage);

    // Vins créés / complétés déjà comptés par le référentiel : jamais comptés deux fois plus bas.
    let referenceCounted = { created: 0, updated: 0 };
    if (output.producers?.length || output.wines?.length) {
      await journal.time('rapprochement', async () => {
        const create = output.createProducers ?? true;
        if (output.producers?.length) await writer.upsertProducers(output.producers, create);
        if (output.wines?.length) await writer.upsertWines(output.wines, create);
      });
      report.reference = writer.report;
      const records = (output.producers?.length ?? 0) + (output.wines?.length ?? 0);
      let skipped = 0;
      for (const [reason, count] of Object.entries(writer.report.skipped)) {
        reject('rapprochement', reason, undefined, undefined, count);
        skipped += count;
      }
      journal.count('rapprochement', records, Math.max(0, records - skipped));
      journal.detail('rapprochement', 'fiches_referentiel', records);
      // Rapport du connecteur de référentiel (LWIN, #264) : vins appariés, créés, complétés.
      journal.detail('rapprochement', 'vins_apparies', writer.report.winesMatched);
      journal.detail('rapprochement', 'vins_crees', writer.report.winesCreated);
      journal.detail('rapprochement', 'vins_completes', writer.report.winesUpdated);
      journal.detail('rapprochement', 'producteurs_crees', writer.report.producersCreated);
      referenceCounted = { created: writer.report.winesCreated, updated: writer.report.winesUpdated };
    }
    // Produits à code-barres : les refus sont comptés sur les observations
    // qui les portent (motif précis plutôt que « vin_non_apparie »).
    let barcodeRefusals = new Map<string, string>();
    if (output.barcodeProducts?.length) {
      barcodeRefusals = await journal.time('rapprochement', () => writer.upsertBarcodeProducts(output.barcodeProducts!));
      report.reference = writer.report;
    }

    // ── 4b. Notes critiques (rapprochement exact uniquement) ────────────────
    if (output.criticScores?.length) {
      const updates = new Map<string, { wineVintageId: string; score: number; source: string }>();
      let accepted = 0;
      await journal.time('rapprochement', async () => {
        for (const score of output.criticScores!) {
          const vintage = parseVintage(score.vintage, now);
          if (!vintage || !(score.score >= 0 && score.score <= 100)) {
            reject('rapprochement', 'ligne_invalide');
            continue;
          }
          // Exact uniquement : une note mal rattachée vaut moins que pas de note.
          const match = await matcher.match(
            { wineName: score.wineName, producer: score.producer, lwin: score.lwin11 ?? score.lwin7 },
            { fuzzy: false },
          );
          if (!match) {
            reject('rapprochement', 'vin_non_apparie');
            continue;
          }
          const wineVintageId = match.wineVintageId ?? (await matcher.vintageId(match.wineId, vintage, ensureVintage));
          updates.set(wineVintageId, { wineVintageId, score: round2(score.score), source: score.source });
          accepted += 1;
        }
      });
      journal.count('rapprochement', output.criticScores.length, accepted);
      journal.detail('rapprochement', 'notes_critiques', output.criticScores.length);
      report.criticScoresUpdated = await journal.time('stockage', () => this.store.updateCriticScores([...updates.values()]));
      journal.detail('stockage', 'notes_mises_a_jour', report.criticScoresUpdated);
    }

    if (!observations.length) return this.finish(report, journal, observations.length, output, options);

    // ── 2. Nettoyage : schéma canonique puis contrôles ──────────────────────
    let items = await journal.time('nettoyage', () => {
      const kept: PipelineItem[] = [];
      for (const raw of observations) {
        const canonical = toCanonical(raw, options.sourceId, now);
        const productRefusal = canonical.barcode ? barcodeRefusals.get(canonical.barcode) : undefined;
        const reason = validateCanonical(canonical, now, productRefusal);
        if (reason) reject('nettoyage', reason, raw.line);
        else kept.push({ raw, canonical });
      }
      return kept;
    });
    journal.count('nettoyage', observations.length, items.length);

    // ── 3. Normalisation : change, 75 cl, prix net comparable, seuil ────────
    const fx = new FxService(this.store, this.frankfurter);
    const normalizedIn = items.length;
    items = await journal.time('normalisation', async () => {
      const kept: PipelineItem[] = [];
      for (const item of items) {
        const quote = await fx.quoteFor(item.canonical.currency!, item.canonical.observedAt);
        if (!quote) {
          reject('normalisation', 'taux_change_indisponible', item.raw.line);
          continue;
        }
        const canonical = normalizeCanonical(item.canonical, quote);
        const rejection = eligibilityRejection({ label: canonical.publishedLabel, priceEur75cl: canonical.priceEur75cl! });
        if (rejection) {
          reject('normalisation', rejection, item.raw.line);
          continue;
        }
        journal.detail('normalisation', `format_${canonical.formatSource}`);
        if (canonical.buyerPremium.status !== 'sans-objet') journal.detail('normalisation', `frais_acheteur_${canonical.buyerPremium.status}`);
        kept.push({ ...item, canonical });
      }
      return kept;
    });
    journal.count('normalisation', normalizedIn, items.length);

    // ── 4c. Rapprochement des observations au référentiel ───────────────────
    const matchIn = items.length;
    items = await journal.time('rapprochement', async () => {
      const kept: PipelineItem[] = [];
      for (const item of items) {
        const matched = await this.match(item, options, { matcher, writer, ensureVintage, barcodeRefusals });
        if ('reason' in matched) {
          reject('rapprochement', matched.reason, item.raw.line);
          continue;
        }
        journal.detail('rapprochement', `methode_${matched.method}`);
        kept.push({ ...item, ...matched });
      }
      return kept;
    });
    journal.count('rapprochement', matchIn, items.length);
    journal.detail('rapprochement', 'vins_crees', writer.report.winesCreated - referenceCounted.created);
    journal.detail('rapprochement', 'vins_completes', writer.report.winesUpdated - referenceCounted.updated);

    // ── 5. Dédoublonnage ─────────────────────────────────────────────────────
    const { list, existing } = await journal.time('dedoublonnage', async () => {
      const rows = new Map<string, ObservationInsert>();
      // Même clé deux fois dans le lot : la dernière version l'emporte.
      for (const item of items) {
        const row = this.toRow(item, options.sourceId, options.runId);
        rows.set(row.dedup_key, row);
      }
      const unique = [...rows.values()];
      return { list: unique, existing: unique.length ? await this.store.existingDedupKeys(unique.map((row) => row.dedup_key)) : new Set<string>() };
    });
    journal.count('dedoublonnage', items.length, list.length);
    journal.detail('dedoublonnage', 'fusionnees_dans_le_lot', items.length - list.length);
    journal.detail('dedoublonnage', 'deja_connues', existing.size);

    // ── 6. Stockage ──────────────────────────────────────────────────────────
    if (list.length) {
      await journal.time('stockage', () => this.store.upsertObservations(list));
      report.updated = list.filter((row) => existing.has(row.dedup_key)).length;
      report.inserted = list.length - report.updated;
      report.affectedVintageIds = [...new Set(list.map((row) => row.wine_vintage_id))];
    }
    journal.count('stockage', list.length, list.length);
    journal.detail('stockage', 'inserees', report.inserted);
    journal.detail('stockage', 'mises_a_jour', report.updated);

    return this.finish(report, journal, observations.length, output, options);
  }

  /**
   * 6 bis. Jeu complet déclaré par la source : les observations déjà écrites
   * qui en sont sorties sont exclues, les lignes d'historique des cotes qui
   * les citent supprimées, leurs millésimes s'ajoutent aux millésimes touchés
   * (synthèses recalculées). Jamais sur une collecte partielle.
   * 7. Journalisation : chaque observation reçue a une issue (écrite, fusionnée ou refusée avec motif).
   */
  private async finish(
    report: IngestReport,
    journal: PipelineJournal,
    observationsCount: number,
    output: ConnectorOutput,
    options: IngestOptions,
  ): Promise<IngestReport> {
    if (output.dataset && !output.partial) {
      const dataset = await journal.time('stockage', () => this.store.reconcileDataset(options.sourceId, output.dataset!));
      report.dataset = dataset;
      report.affectedVintageIds = [...new Set([...report.affectedVintageIds, ...dataset.vintageIds])];
      journal.detail('stockage', 'exclues_hors_jeu', dataset.excluded);
      journal.detail('stockage', 'reintegrees_au_jeu', dataset.restored);
      journal.detail('stockage', 'historique_cotes_supprime', dataset.valuationsPurged);
    }
    await journal.time('journalisation', () => {
      journal.count('journalisation', observationsCount, observationsCount);
      journal.detail('journalisation', 'motifs_distincts', Object.keys(report.reasons).length);
      journal.detail('journalisation', 'erreurs_de_ligne', report.lineErrors.length);
    });
    report.steps = journal.toJSON();
    return report;
  }

  private async match(
    item: PipelineItem,
    options: IngestOptions,
    tools: {
      matcher: WineMatcher;
      writer: ReferenceWriter;
      ensureVintage: (wineId: string, vintage: string) => Promise<string>;
      barcodeRefusals: Map<string, string>;
    },
  ): Promise<{ wineVintageId: string; confidence: number; method: string } | { reason: RejectionReason }> {
    const observation = item.canonical;
    const vintage = observation.vintage!;
    let wineVintageId = observation.wineVintageId;
    let confidence = observation.matchConfidence ?? 1;
    let method = wineVintageId ? 'requete-par-vin' : '';
    if (!wineVintageId) {
      const match = await tools.matcher.match({
        wineName: observation.cuvee,
        producer: item.raw.producer,
        lwin: item.raw.lwin,
        barcode: item.raw.barcode,
      });
      let wineId = match?.wineId ?? null;
      if (match) {
        confidence = match.confidence;
        method = match.method;
        wineVintageId = match.wineVintageId ?? null;
      } else if (options.allowCreateWines && observation.producer && observation.wineType) {
        wineId = await tools.writer.createFromObservation({
          wineName: observation.cuvee,
          producer: observation.producer,
          wineType: observation.wineType,
          region: observation.region,
          country: item.raw.country,
        });
        method = 'cree-depuis-import';
        confidence = 1;
      }
      if (!wineId) {
        const refusal = observation.barcode ? tools.barcodeRefusals.get(observation.barcode) : undefined;
        return { reason: refusal ?? 'vin_non_apparie' };
      }
      wineVintageId ??= await tools.matcher.vintageId(wineId, vintage, tools.ensureVintage);
    }
    return { wineVintageId, confidence, method };
  }

  /** Ligne `market_observations` depuis l'enregistrement canonique normalisé et rapproché. */
  private toRow(item: PipelineItem, sourceId: string, runId: string | null): ObservationInsert {
    const { raw, canonical: c } = item;
    const isAuction = AUCTION_KINDS.has(c.kind);
    const vintage = c.vintage!;
    return {
      source_id: sourceId,
      sync_run_id: runId,
      wine_vintage_id: item.wineVintageId!,
      kind: c.kind,
      raw_name: (c.producer && !c.cuvee.toLowerCase().includes(c.producer.toLowerCase())
        ? `${c.producer} — ${c.cuvee} ${vintage}`
        : `${c.cuvee} ${vintage}`
      ).slice(0, 500),
      match_confidence: Math.min(1, Math.max(0, Math.round((item.confidence ?? 1) * 1000) / 1000)),
      price: round2(c.rawPrice),
      currency: c.currency!,
      fx_rate_per_eur: c.fx!.ratePerEur,
      price_eur: c.priceEur!,
      price_eur_75cl: c.priceEur75cl!,
      includes_buyer_premium: isAuction ? c.buyerPremium.status === 'inclus' : (raw.includesBuyerPremium ?? null),
      buyer_premium_pct: isAuction ? c.buyerPremium.pct : null,
      includes_vat: raw.includesVat ?? null,
      tax_country: c.taxCountry,
      price_tax_basis: c.priceTaxBasis,
      includes_excise: c.includesExcise,
      format: c.format!,
      volume_ml: c.volumeMl!,
      lot_quantity: c.lotQuantity,
      observed_at: new Date(c.observedAt).toISOString(),
      country: c.country,
      venue: c.venue,
      sale_name: c.saleName,
      lot_number: c.lotNumber,
      external_ref: c.externalRef,
      url: c.url,
      provenance: c.provenance,
      license: c.license,
      raw: {
        ...(raw.raw ?? {}),
        match: item.method ?? '',
        // Convention de prix appliquée (audit) : voir canonical.ts.
        canonique: {
          nature: c.nature,
          prixNetComparableEur75cl: c.netComparableEur75cl,
          fraisAcheteur: c.buyerPremium.status,
          tva: c.vat,
          format: c.formatSource,
          tauxBce: c.fx ? { taux: c.fx.ratePerEur, date: c.fx.date } : null,
          etat: c.condition.status,
        },
      },
      dedup_key: dedupKey(sourceId, { ...raw, vintage }),
    };
  }
}
