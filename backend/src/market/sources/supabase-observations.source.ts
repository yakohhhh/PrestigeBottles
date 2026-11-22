import { Injectable } from '@nestjs/common';
import type { SupabaseClient } from '@supabase/supabase-js';
import { assertDb, databaseConfigured, supabaseAdmin } from '../../database/supabase-admin';
import { agingMentionCompatible, agingMentionOf } from '../../market-data/aging-mention';
import { REALIZED_KINDS, type ObservationKind } from '../../market-data/contract';
import { FUZZY_MATCH_MARGIN, FUZZY_MATCH_THRESHOLD } from '../../market-data/matcher';
import { sourceName } from '../../market-data/registry';
import { realizedPriceEur, REALIZED_LOOKBACK_DAYS } from '../../market-data/summary';
import { BOTTLE_FORMATS, type BottleFormat, type ComparableQuery, type ComparableSale, type MarketSource } from '../market-source.interface';
import { normalizeWineName } from '../wine-name';

type Row = Record<string, unknown>;

const CACHE_TTL_MS = 5 * 60_000;
const MAX_COMPARABLES = 100;

/**
 * Source « observations Supabase » : ventes conclues réellement ingérées
 * (`market_observations`, natures `REALIZED_KINDS`, 36 mois) pour le moteur
 * de valorisation des caves (#69, insights, OCR). Prix marchands et annonces
 * n'en font jamais partie. Appariement prudent : nom exact ou similarité
 * trigramme ≥ seuil avec marge sur le second candidat, parmi les vins de même
 * mention de vieillissement (une Reserva n'est pas cotée comme une Gran
 * Reserva), sinon aucun comparable.
 */
@Injectable()
export class SupabaseObservationsSource implements MarketSource {
  readonly name = 'observations-supabase';
  private readonly cache = new Map<string, { at: number; sales: ComparableSale[] }>();

  constructor(
    private readonly clientFactory: () => SupabaseClient = supabaseAdmin,
    private readonly isConfigured: () => boolean = databaseConfigured,
  ) {}

  async findComparables(query: ComparableQuery): Promise<ComparableSale[]> {
    const wanted = normalizeWineName(query.nom);
    if (!wanted || !/^(\d{4}|NV)$/.test(query.millesime) || !this.isConfigured()) return [];
    const key = `${wanted}|${query.millesime}`;
    const cached = this.cache.get(key);
    if (cached && Date.now() - cached.at < CACHE_TTL_MS) return cached.sales;

    const sales = await this.load(wanted, query.millesime).catch((error: unknown) => {
      // Une panne de base ne doit pas casser la valorisation : repli documenté du moteur.
      console.error('[market] observations indisponibles :', error instanceof Error ? error.message : error);
      return [] as ComparableSale[];
    });
    this.cache.set(key, { at: Date.now(), sales });
    return sales;
  }

  private async load(wanted: string, millesime: string): Promise<ComparableSale[]> {
    const db = this.clientFactory();
    const hits = ((assertDb(await db.rpc('search_wines', { query: wanted, max_results: 5 }), 'search_wines') ?? []) as Row[]).filter((hit) =>
      agingMentionCompatible(wanted, agingMentionOf(String(hit.wine_name))),
    );
    const exact = hits.find((hit) => normalizeWineName(String(hit.wine_name)) === wanted);
    const [first, second] = hits;
    const similarity = (hit: Row | undefined) => Number(hit?.similarity ?? 0);
    const chosen =
      exact ??
      (first && similarity(first) >= FUZZY_MATCH_THRESHOLD && (!second || similarity(first) - similarity(second) >= FUZZY_MATCH_MARGIN)
        ? first
        : undefined);
    if (!chosen) return [];

    const vintages = (assertDb(
      await db.from('wine_vintages').select('id').eq('wine_id', String(chosen.wine_id)).eq('vintage', millesime).limit(1),
      'wine_vintages',
    ) ?? []) as Row[];
    if (!vintages[0]) return [];

    const since = new Date(Date.now() - REALIZED_LOOKBACK_DAYS * 86_400_000).toISOString();
    const rows = (assertDb(
      await db
        .from('market_observations')
        .select('id, source_id, kind, price_eur, price_eur_75cl, format, observed_at, venue, provenance, external_ref, includes_buyer_premium, buyer_premium_pct')
        .eq('wine_vintage_id', String(vintages[0].id))
        .eq('excluded', false)
        .in('kind', [...REALIZED_KINDS])
        .gte('observed_at', since)
        .order('observed_at', { ascending: false })
        .limit(MAX_COMPARABLES),
      'market_observations (comparables)',
    ) ?? []) as Row[];

    return rows.map((row) => {
      const format = String(row.format) in BOTTLE_FORMATS ? (String(row.format) as BottleFormat) : 'bouteille';
      return {
        source: sourceName(String(row.source_id)),
        wine: wanted,
        millesime,
        priceEur: realizedPriceEur({
          id: String(row.id),
          wineVintageId: String(vintages[0].id),
          sourceId: String(row.source_id),
          kind: row.kind as ObservationKind,
          priceEur: Number(row.price_eur),
          priceEur75cl: Number(row.price_eur_75cl),
          format,
          observedAt: String(row.observed_at),
          venue: null,
          provenance: null,
          externalRef: null,
          includesBuyerPremium: typeof row.includes_buyer_premium === 'boolean' ? row.includes_buyer_premium : null,
          buyerPremiumPct: row.buyer_premium_pct === null || row.buyer_premium_pct === undefined ? null : Number(row.buyer_premium_pct),
          stat: null,
        }),
        saleDate: String(row.observed_at).slice(0, 10),
        format,
        provenance: typeof row.provenance === 'string' ? row.provenance : undefined,
        reference: typeof row.external_ref === 'string' ? row.external_ref : String(row.id),
      };
    });
  }
}
