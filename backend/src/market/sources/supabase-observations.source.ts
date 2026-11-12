import { Injectable } from '@nestjs/common';
import type { SupabaseClient } from '@supabase/supabase-js';
import { assertDb, databaseConfigured, supabaseAdmin } from '../../database/supabase-admin';
import { REALIZED_KINDS, type ObservationKind } from '../../market-data/contract';
import { FUZZY_MATCH_MARGIN, FUZZY_MATCH_THRESHOLD } from '../../market-data/matcher';
import type { SummaryObservation } from '../../market-data/store';
import { REALIZED_LOOKBACK_DAYS } from '../../market-data/summary';
import type { ComparableQuery, ComparableSale, MarketSource } from '../market-source.interface';
import { normalizeWineName } from '../wine-name';
import { comparableFromObservation } from './observation-comparable';

type Row = Record<string, unknown>;

const CACHE_TTL_MS = 5 * 60_000;
/** Taille de page de lecture des ventes (pas un plafond : toutes les pages sont lues). */
const PAGE = 1000;

/**
 * Source « observations Supabase » : ventes conclues réellement ingérées
 * (`market_observations`, natures `REALIZED_KINDS`, 36 mois) pour le moteur
 * de valorisation des caves (#69, insights, OCR). Prix marchands et annonces
 * n'en font jamais partie. Appariement prudent : nom exact ou similarité
 * trigramme ≥ seuil avec marge sur le second candidat, sinon aucun comparable.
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
    const hits = (assertDb(await db.rpc('search_wines', { query: wanted, max_results: 5 }), 'search_wines') ?? []) as Row[];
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

    // Fenêtre large de 36 mois + 2 jours : le calcul de la cote applique la fenêtre exacte, au jour près.
    const since = new Date(Date.now() - (REALIZED_LOOKBACK_DAYS + 2) * 86_400_000).toISOString();
    const vintageId = String(vintages[0].id);
    // Toutes les ventes de la fenêtre, par pages (aucun plafond) : même jeu que la synthèse de marché (#194).
    const rows: Row[] = [];
    for (let from = 0; ; from += PAGE) {
      const page = (assertDb(
        await db
          .from('market_observations')
          .select(
            'id, source_id, kind, price_eur, price_eur_75cl, format, observed_at, venue, sale_name, country, currency, url, provenance, external_ref, includes_buyer_premium, buyer_premium_pct, includes_vat, tax_country, price_tax_basis, includes_excise',
          )
          .eq('wine_vintage_id', vintageId)
          .eq('excluded', false)
          .in('kind', [...REALIZED_KINDS])
          .gte('observed_at', since)
          .order('observed_at', { ascending: false })
          .order('id')
          .range(from, from + PAGE - 1),
        'market_observations (comparables)',
      ) ?? []) as Row[];
      rows.push(...page);
      if (page.length < PAGE) break;
    }

    const text = (value: unknown) => (typeof value === 'string' && value.trim() ? value.trim() : null);
    return rows.map((row) =>
      comparableFromObservation(
        {
          id: String(row.id),
          wineVintageId: vintageId,
          sourceId: String(row.source_id),
          kind: row.kind as ObservationKind,
          priceEur: Number(row.price_eur),
          priceEur75cl: Number(row.price_eur_75cl),
          format: String(row.format),
          observedAt: String(row.observed_at),
          venue: text(row.venue),
          provenance: text(row.provenance),
          externalRef: text(row.external_ref),
          includesBuyerPremium: typeof row.includes_buyer_premium === 'boolean' ? row.includes_buyer_premium : null,
          buyerPremiumPct: row.buyer_premium_pct === null || row.buyer_premium_pct === undefined ? null : Number(row.buyer_premium_pct),
          stat: null,
          saleName: text(row.sale_name),
          country: text(row.country),
          currency: text(row.currency),
          url: text(row.url),
          includesVat: typeof row.includes_vat === 'boolean' ? row.includes_vat : null,
          taxCountry: text(row.tax_country),
          priceTaxBasis: text(row.price_tax_basis) as SummaryObservation['priceTaxBasis'],
          includesExcise: typeof row.includes_excise === 'boolean' ? row.includes_excise : null,
        },
        wanted,
        millesime,
      ),
    );
  }
}
