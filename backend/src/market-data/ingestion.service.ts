import { eligibilityRejection, FORMAT_VOLUMES_ML, formatFromVolume, type BottleFormatName } from '../shared/eligibility';
import { FrankfurterClient } from './connectors/frankfurter.connector';
import { dedupKey } from './dedup';
import { FxService } from './fx';
import { WineMatcher } from './matcher';
import { normalizeCountry, normalizeCurrency, parseVintage, round2 } from './normalize';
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
}

const AUCTION_KINDS = new Set(['enchere_marteau', 'enchere_frais_inclus']);

/**
 * Pipeline d'ingestion : taux de change, référentiel, notes critiques puis
 * observations de prix (validation, appariement, conversion en euros,
 * équivalent 75 cl, contrôle d'éligibilité, clé de déduplication, écriture
 * par lots `on conflict (dedup_key)`).
 */
export class MarketIngestionService {
  constructor(
    private readonly store: MarketStore,
    private readonly frankfurter: FrankfurterClient = new FrankfurterClient(),
  ) {}

  async ingest(output: ConnectorOutput, options: IngestOptions): Promise<IngestReport> {
    const now = options.now ?? new Date();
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
    };
    const reject = (reason: RejectionReason, line?: number, detail?: string) => {
      report.rejected += 1;
      report.reasons[reason] = (report.reasons[reason] ?? 0) + 1;
      if (line !== undefined) report.lineErrors.push({ line, reason: detail ?? reason });
    };
    for (const item of output.rejected ?? []) reject(item.reason, item.line, item.detail);

    if (output.fxRates?.length) report.fxRatesStored = await this.store.upsertFxRates(output.fxRates);

    const needsIndex = Boolean(
      output.producers?.length || output.wines?.length || output.barcodeProducts?.length || output.criticScores?.length || output.observations?.length,
    );
    if (!needsIndex) return report;

    const index = await this.store.loadWineIndex();
    const matcher = new WineMatcher(index, (query, limit) => this.store.searchWines(query, limit));
    const writer = new ReferenceWriter(this.store, matcher, index.map((entry) => entry.slug));
    const ensureVintage = (wineId: string, vintage: string) => this.store.ensureVintage(wineId, vintage);

    // ── Référentiel ──────────────────────────────────────────────────────────
    if (output.producers?.length || output.wines?.length) {
      const create = output.createProducers ?? true;
      if (output.producers?.length) await writer.upsertProducers(output.producers, create);
      if (output.wines?.length) await writer.upsertWines(output.wines, create);
      report.reference = writer.report;
      for (const [reason, count] of Object.entries(writer.report.skipped)) {
        report.rejected += count;
        report.reasons[reason] = (report.reasons[reason] ?? 0) + count;
      }
    }
    // Produits à code-barres : les refus sont comptés sur les observations
    // qui les portent (motif précis plutôt que « vin_non_apparie »).
    let barcodeRefusals = new Map<string, string>();
    if (output.barcodeProducts?.length) {
      barcodeRefusals = await writer.upsertBarcodeProducts(output.barcodeProducts);
      report.reference = writer.report;
    }

    // ── Notes critiques ──────────────────────────────────────────────────────
    if (output.criticScores?.length) {
      const updates = new Map<string, { wineVintageId: string; score: number; source: string }>();
      for (const score of output.criticScores) {
        const vintage = parseVintage(score.vintage, now);
        if (!vintage || !(score.score >= 0 && score.score <= 100)) {
          reject('ligne_invalide');
          continue;
        }
        // Exact uniquement : une note mal rattachée vaut moins que pas de note.
        const match = await matcher.match(
          { wineName: score.wineName, producer: score.producer, lwin: score.lwin11 ?? score.lwin7 },
          { fuzzy: false },
        );
        if (!match) {
          reject('vin_non_apparie');
          continue;
        }
        const wineVintageId = match.wineVintageId ?? (await matcher.vintageId(match.wineId, vintage, ensureVintage));
        updates.set(wineVintageId, { wineVintageId, score: round2(score.score), source: score.source });
      }
      report.criticScoresUpdated = await this.store.updateCriticScores([...updates.values()]);
    }

    // ── Observations de prix ─────────────────────────────────────────────────
    if (output.observations?.length) {
      const fx = new FxService(this.store, this.frankfurter);
      const rows = new Map<string, ObservationInsert>();
      for (const observation of output.observations) {
        const prepared = await this.prepare(observation, { ...options, now }, { fx, matcher, writer, ensureVintage, barcodeRefusals });
        if ('reason' in prepared) {
          reject(prepared.reason, observation.line);
          continue;
        }
        // Même clé deux fois dans le lot : la dernière version l'emporte.
        rows.set(prepared.row.dedup_key, prepared.row);
      }
      const list = [...rows.values()];
      if (list.length) {
        const existing = await this.store.existingDedupKeys(list.map((row) => row.dedup_key));
        await this.store.upsertObservations(list);
        report.updated = list.filter((row) => existing.has(row.dedup_key)).length;
        report.inserted = list.length - report.updated;
        report.affectedVintageIds = [...new Set(list.map((row) => row.wine_vintage_id))];
      }
    }
    return report;
  }

  private async prepare(
    observation: RawObservation,
    options: IngestOptions & { now: Date },
    tools: {
      fx: FxService;
      matcher: WineMatcher;
      writer: ReferenceWriter;
      ensureVintage: (wineId: string, vintage: string) => Promise<string>;
      barcodeRefusals?: Map<string, string>;
    },
  ): Promise<{ row: ObservationInsert } | { reason: RejectionReason }> {
    const wineName = observation.wineName?.trim();
    if (!wineName || !Number.isFinite(observation.price)) return { reason: 'ligne_invalide' };
    // Produit hors périmètre d'après ses catégories : jamais rattaché par son seul nom.
    const productRefusal = observation.barcode ? tools.barcodeRefusals?.get(observation.barcode) : undefined;
    if (productRefusal === 'spiritueux' || productRefusal === 'hors_perimetre') return { reason: productRefusal };

    const vintage = parseVintage(observation.vintage, options.now);
    if (!vintage) return { reason: 'millesime_invalide' };

    const observedAt = new Date(observation.observedAt);
    if (Number.isNaN(observedAt.getTime()) || observedAt.getTime() > options.now.getTime() + 86_400_000) {
      return { reason: 'date_invalide' };
    }

    const label = [observation.producer, wineName, typeof observation.raw?.title === 'string' ? observation.raw.title : '']
      .filter(Boolean)
      .join(' ');

    const currency = normalizeCurrency(observation.currency);
    if (!currency) return { reason: 'devise_invalide' };
    if (observation.price <= 0) return { reason: 'prix_invalide' };

    // Format et volume : la contenance explicite prime (500 ml, 620 ml…).
    const explicitVolume = observation.volumeMl && observation.volumeMl >= 187 && observation.volumeMl <= 30_000 ? Math.round(observation.volumeMl) : null;
    const format: BottleFormatName = observation.format ?? (explicitVolume ? formatFromVolume(explicitVolume) : 'bouteille');
    const volumeMl = explicitVolume ?? FORMAT_VOLUMES_ML[format];

    const rate = await tools.fx.rateFor(currency, observedAt);
    if (!rate) return { reason: 'taux_change_indisponible' };
    const priceEur = round2(observation.price / rate);
    const priceEur75cl = round2((priceEur * 750) / volumeMl);

    const rejection = eligibilityRejection({ label, priceEur75cl });
    if (rejection) return { reason: rejection };

    // Appariement au référentiel.
    let wineVintageId = observation.wineVintageId ?? null;
    let confidence = observation.matchConfidence ?? 1;
    let method = wineVintageId ? 'requete-par-vin' : '';
    if (!wineVintageId) {
      const match = await tools.matcher.match({ wineName, producer: observation.producer, lwin: observation.lwin, barcode: observation.barcode });
      let wineId = match?.wineId ?? null;
      if (match) {
        confidence = match.confidence;
        method = match.method;
        wineVintageId = match.wineVintageId ?? null;
      } else if (options.allowCreateWines && observation.producer?.trim() && observation.wineType) {
        wineId = await tools.writer.createFromObservation({
          wineName,
          producer: observation.producer.trim(),
          wineType: observation.wineType,
          region: observation.region,
          country: observation.country,
        });
        method = 'cree-depuis-import';
        confidence = 1;
      }
      if (!wineId) {
        const refusal = observation.barcode ? tools.barcodeRefusals?.get(observation.barcode) : undefined;
        return { reason: refusal ?? 'vin_non_apparie' };
      }
      wineVintageId ??= await tools.matcher.vintageId(wineId, vintage, tools.ensureVintage);
    }

    const isAuction = AUCTION_KINDS.has(observation.kind);
    const includesBuyerPremium =
      observation.includesBuyerPremium ?? (observation.kind === 'enchere_frais_inclus' ? true : observation.kind === 'enchere_marteau' ? false : null);
    const premium = observation.buyerPremiumPct;
    const url = observation.url && /^https:\/\/\S+$/.test(observation.url) ? observation.url.slice(0, 2000) : null;
    const lotQuantity = Math.min(10_000, Math.max(1, Math.round(observation.lotQuantity ?? 1)));

    return {
      row: {
        source_id: options.sourceId,
        sync_run_id: options.runId,
        wine_vintage_id: wineVintageId,
        kind: observation.kind,
        raw_name: (observation.producer && !wineName.toLowerCase().includes(observation.producer.toLowerCase())
          ? `${observation.producer} — ${wineName} ${vintage}`
          : `${wineName} ${vintage}`
        ).slice(0, 500),
        match_confidence: Math.min(1, Math.max(0, Math.round(confidence * 1000) / 1000)),
        price: round2(observation.price),
        currency,
        fx_rate_per_eur: rate,
        price_eur: priceEur,
        price_eur_75cl: priceEur75cl,
        includes_buyer_premium: isAuction ? includesBuyerPremium : (observation.includesBuyerPremium ?? null),
        buyer_premium_pct: isAuction && typeof premium === 'number' && premium >= 0 && premium <= 60 ? premium : null,
        includes_vat: observation.includesVat ?? null,
        format,
        volume_ml: volumeMl,
        lot_quantity: lotQuantity,
        observed_at: observedAt.toISOString(),
        country: normalizeCountry(observation.country),
        venue: observation.venue?.slice(0, 200) ?? null,
        sale_name: observation.saleName?.slice(0, 300) ?? null,
        lot_number: observation.lotNumber?.slice(0, 50) ?? null,
        external_ref: observation.externalRef?.slice(0, 200) ?? null,
        url,
        provenance: observation.provenance?.slice(0, 500) ?? null,
        license: observation.license.slice(0, 500),
        raw: { ...(observation.raw ?? {}), match: method },
        dedup_key: dedupKey(options.sourceId, { ...observation, vintage }),
      },
    };
  }
}
