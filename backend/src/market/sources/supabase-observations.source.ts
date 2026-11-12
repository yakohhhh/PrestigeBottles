import { Injectable } from '@nestjs/common';
import type { SupabaseClient } from '@supabase/supabase-js';
import { assertDb, databaseConfigured, supabaseAdmin } from '../../database/supabase-admin';
import { REALIZED_KINDS, type ObservationKind } from '../../market-data/contract';
import { chooseEngineWine, ENGINE_SEARCH_LIMIT, type EngineWineCandidate } from '../../market-data/matcher';
import { sourceName } from '../../market-data/registry';
import { realizedPriceEur, REALIZED_LOOKBACK_DAYS } from '../../market-data/summary';
import {
  BOTTLE_FORMATS,
  type BottleFormat,
  type ComparableQuery,
  type ComparableSale,
  type EngineWineMatch,
  type MarketSource,
} from '../market-source.interface';
import { normalizeWineName } from '../wine-name';

type Row = Record<string, unknown>;

const CACHE_TTL_MS = 5 * 60_000;
const MAX_COMPARABLES = 100;

/**
 * Source « observations Supabase » : ventes conclues réellement ingérées
 * (`market_observations`, natures `REALIZED_KINDS`, 36 mois) pour le moteur
 * de valorisation des caves (#69, insights, OCR). Prix marchands et annonces
 * n'en font jamais partie. Appariement prudent et partagé (`chooseEngineWine`) :
 * nom ou alias exact, sinon similarité trigramme ≥ seuil avec marge sur le
 * second candidat et sans mot de variante, sinon aucun comparable.
 */
@Injectable()
export class SupabaseObservationsSource implements MarketSource {
  readonly name = 'observations-supabase';
  private readonly cache = new Map<string, { at: number; match: EngineWineMatch | null; sales: ComparableSale[] }>();

  constructor(
    private readonly clientFactory: () => SupabaseClient = supabaseAdmin,
    private readonly isConfigured: () => boolean = databaseConfigured,
  ) {}

  /** Millésime du référentiel retenu pour la bouteille (celui dont les ventes sont lues, même cache). */
  async matchWine(query: ComparableQuery): Promise<EngineWineMatch | null> {
    return (await this.resolve(query))?.match ?? null;
  }

  async findComparables(query: ComparableQuery): Promise<ComparableSale[]> {
    return (await this.resolve(query))?.sales ?? [];
  }

  private async resolve(query: ComparableQuery): Promise<{ match: EngineWineMatch | null; sales: ComparableSale[] } | null> {
    const wanted = normalizeWineName(query.nom);
    if (!wanted || !/^(\d{4}|NV)$/.test(query.millesime) || !this.isConfigured()) return null;
    const key = `${wanted}|${query.millesime}`;
    const cached = this.cache.get(key);
    if (cached && Date.now() - cached.at < CACHE_TTL_MS) return cached;

    const loaded = await this.load(query.nom, wanted, query.millesime).catch((error: unknown) => {
      // Une panne de base ne doit pas casser la valorisation : repli documenté du moteur.
      console.error('[market] observations indisponibles :', error instanceof Error ? error.message : error);
      return { match: null, sales: [] as ComparableSale[] };
    });
    const entry = { at: Date.now(), ...loaded };
    this.cache.set(key, entry);
    return entry;
  }

  private async load(nom: string, wanted: string, millesime: string): Promise<{ match: EngineWineMatch | null; sales: ComparableSale[] }> {
    const db = this.clientFactory();
    const hits = (assertDb(await db.rpc('search_wines', { query: wanted, max_results: ENGINE_SEARCH_LIMIT }), 'search_wines') ?? []) as Row[];
    const candidates: EngineWineCandidate[] = hits.map((hit) => ({
      wineId: String(hit.wine_id),
      wineName: String(hit.wine_name),
      producerName: typeof hit.producer_name === 'string' ? hit.producer_name : '',
      similarity: Number(hit.similarity ?? 0),
    }));
    const aliases = await this.aliasesOf(db, candidates.map((candidate) => candidate.wineId));
    const choice = chooseEngineWine(nom, candidates.map((candidate) => ({ ...candidate, aliases: aliases.get(candidate.wineId) ?? [] })));
    if (!choice) return { match: null, sales: [] };

    const vintages = (assertDb(
      await db.from('wine_vintages').select('id').eq('wine_id', choice.hit.wineId).eq('vintage', millesime).limit(1),
      'wine_vintages',
    ) ?? []) as Row[];
    if (!vintages[0]) return { match: null, sales: [] };
    const match: EngineWineMatch = {
      wineId: choice.hit.wineId,
      wineVintageId: String(vintages[0].id),
      wineName: choice.hit.wineName,
      vintage: millesime,
      method: choice.method,
      confidence: choice.confidence,
    };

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

    const sales = rows.map((row): ComparableSale => {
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
    return { match, sales };
  }

  /** Libellés usuels (`wines.metadata.aliases`) des vins trouvés ; aucun si la lecture échoue. */
  private async aliasesOf(db: SupabaseClient, wineIds: string[]): Promise<Map<string, string[]>> {
    const aliases = new Map<string, string[]>();
    if (wineIds.length === 0) return aliases;
    try {
      const rows = (assertDb(await db.from('wines').select('id, metadata').in('id', wineIds), 'wines (alias)') ?? []) as Row[];
      for (const row of rows) {
        const list = (row.metadata as { aliases?: unknown } | null)?.aliases;
        if (Array.isArray(list)) aliases.set(String(row.id), list.filter((alias): alias is string => typeof alias === 'string'));
      }
    } catch (error) {
      console.error('[market] alias indisponibles :', error instanceof Error ? error.message : error);
    }
    return aliases;
  }
}
