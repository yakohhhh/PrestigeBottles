import { Injectable } from '@nestjs/common';
import type { SupabaseClient } from '@supabase/supabase-js';
import { assertDb, databaseConfigured, supabaseAdmin } from '../../database/supabase-admin';
import { REALIZED_KINDS, type ObservationKind } from '../../market-data/contract';
import { chooseEngineWine, ENGINE_SEARCH_LIMIT, type EngineWineCandidate } from '../../market-data/matcher';
import type { SummaryObservation } from '../../market-data/store';
import { REALIZED_LOOKBACK_DAYS } from '../../market-data/summary';
import type { ComparableQuery, ComparableSale, EngineWineMatch, MarketSource } from '../market-source.interface';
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
 * n'en font jamais partie. Appariement prudent et partagé (`chooseEngineWine`),
 * parmi les vins de même mention de vieillissement (une Reserva n'est pas cotée
 * comme une Gran Reserva, #196) : nom ou alias exact, sinon similarité
 * trigramme ≥ seuil avec marge sur le second candidat et sans mot de variante,
 * sinon aucun comparable. Toutes les ventes de la fenêtre sont lues, comme la
 * synthèse de marché (#194).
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
    const vintageId = String(vintages[0].id);
    const match: EngineWineMatch = {
      wineId: choice.hit.wineId,
      wineVintageId: vintageId,
      wineName: choice.hit.wineName,
      vintage: millesime,
      method: choice.method,
      confidence: choice.confidence,
    };

    // Fenêtre large de 36 mois + 2 jours : le calcul de la cote applique la fenêtre exacte, au jour près.
    const since = new Date(Date.now() - (REALIZED_LOOKBACK_DAYS + 2) * 86_400_000).toISOString();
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
    const sales = rows.map((row) =>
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
