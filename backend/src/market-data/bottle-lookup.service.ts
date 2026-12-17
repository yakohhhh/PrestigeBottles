import type {
  BottleMarketLookup,
  BottleMarketLookupRequest,
  LookupSourceResult,
  MarketWine,
  MarketWineDetail,
  ObservedShelfPrice,
} from './contract';
import { envUrl, envValue } from './env';
import { requestJson, safeErrorMessage } from './http';
import type { MarketQueryService } from './market-query.service';
import { pickMarketWine, type KnownWine } from '../market/wine-name';
import { REFERENTIEL_WINES } from './referentiel.data';
import { MIN_BOTTLE_PRICE_EUR } from '../shared/eligibility';
import type { FetchLike } from './types';
import { say } from '../common/lang';

interface OpenPricesBarcodeItem {
  id: number;
  price?: number | string | null;
  currency?: string | null;
  date?: string | null;
  price_is_discounted?: boolean | null;
  duplicate_of?: number | null;
  location?: { osm_name?: string | null; osm_address_city?: string | null; osm_address_country_code?: string | null } | null;
  proof?: { type?: string | null } | null;
}

/** Référentiel de départ (noms, alias, producteurs) : les vins voisins que la recherche doit écarter. */
const REFERENTIEL_KNOWN: readonly KnownWine[] = REFERENTIEL_WINES.map((wine) => ({
  name: wine.name,
  aliases: wine.aliases,
  producer: wine.producer,
}));
/** Taille des pages lues pour réunir TOUS les vins du millésime (jamais une page tronquée). */
const LOOKUP_PAGE_SIZE = 100;
const LOOKUP_MAX_PAGES = 10;

/** Sources de prix payantes ou sous licence : citées pour dire ce qui n'a pas pu être consulté. */
const LICENSED_SOURCES = new Set(['wine-searcher', 'liv-ex', 'ebay', 'idealwine', 'sothebys', 'christies', 'acker', 'zachys', 'hart-davis-hart', 'bonhams', 'baghera', 'drouot', 'winebid']);

/**
 * Recherche, pour UNE bouteille de cave, de tout ce que les sources connectées
 * savent d'elle : référence du marché (ventes, offres, annonces) et prix
 * relevés pour son code-barres. Le résultat dit toujours ce qui a été consulté
 * et pourquoi rien n'a été trouvé : jamais de prix inventé.
 */
export class BottleMarketLookupService {
  constructor(
    private readonly query: MarketQueryService,
    private readonly options: { fetch?: FetchLike } = {},
  ) {}

  async lookup(request: BottleMarketLookupRequest): Promise<BottleMarketLookup> {
    const [match, shelf, sources] = await Promise.all([
      this.findMarketWine(request).catch(() => null),
      this.shelfPrices(request.barcode),
      this.query.sources(),
    ]);

    const sales = match?.sales.length ?? 0;
    const offers = (match?.offers.length ?? 0) + (match?.listings.length ?? 0);
    const results: LookupSourceResult[] = [
      {
        id: 'referentiel',
        name: say('Référentiel du marché Prestige Bottles', 'Catálogo de referencias de Prestige Bottles'),
        status: 'consultee',
        results: sales + offers,
        note: match
          ? say(
              `Rapprochée de « ${match.wine.wineName} ${match.wine.vintage} » : ${sales} vente(s) conclue(s), ${offers} offre(s).`,
              `Vinculada a «${match.wine.wineName} ${match.wine.vintage}»: ${sales} venta(s) cerrada(s), ${offers} oferta(s).`,
            )
          : request.wineVintageId === null
            ? say(
                'Aucune référence retenue pour cette bouteille : rapprochement absent ou à confirmer sur la fiche.',
                'Ninguna referencia seleccionada para esta botella: correspondencia ausente o por confirmar en la ficha.',
              )
            : say(
                `Aucune référence correspondante parmi les vins suivis (≥ ${MIN_BOTTLE_PRICE_EUR} € la bouteille).`,
                `Ninguna referencia correspondiente entre los vinos seguidos (≥ ${MIN_BOTTLE_PRICE_EUR} € la botella).`,
              ),
      },
      {
        id: 'open-prices',
        name: say('Open Prices (prix relevés en magasin)', 'Open Prices (precios observados en tienda)'),
        status: shelf.status,
        results: shelf.prices.length,
        note:
          shelf.status === 'indisponible'
            ? say(`Service injoignable : ${shelf.error}`, `Servicio inaccesible: ${shelf.error}`)
            : !request.barcode
              ? say(
                  'Pas de code-barres enregistré pour cette bouteille : rescannez la contre-étiquette pour le lire.',
                  'No hay código de barras registrado para esta botella: vuelve a escanear la contraetiqueta para leerlo.',
                )
              : say(`${shelf.prices.length} prix relevé(s) pour le code ${request.barcode}.`, `${shelf.prices.length} precio(s) observado(s) para el código ${request.barcode}.`),
      },
      ...sources
        .filter((source) => LICENSED_SOURCES.has(source.id))
        .map((source): LookupSourceResult => ({
          id: source.id,
          name: source.name,
          status: source.configured ? 'consultee' : 'non-configuree',
          results: match ? (match.sales.concat(match.offers, match.listings).filter((o) => o.sourceId === source.id).length) : 0,
          note: source.configured
            ? say('Synchronisée avec le référentiel du marché.', 'Sincronizada con el catálogo de referencias.')
            : say(`Non configurée (${source.requiredEnv.join(', ') || 'accès à obtenir'}).`, `Sin configurar (${source.requiredEnv.join(', ') || 'acceso pendiente'}).`),
        })),
    ];

    return {
      checkedAt: new Date().toISOString(),
      query: request,
      match,
      shelfPrices: shelf.prices,
      sources: results,
      salesCount: sales,
      summary: this.summary(request, match, shelf.prices, results),
    };
  }

  private summary(
    request: BottleMarketLookupRequest,
    match: MarketWineDetail | null,
    shelf: ObservedShelfPrice[],
    sources: LookupSourceResult[],
  ): string {
    const missing = sources.filter((s) => s.status === 'non-configuree').length;
    if (match && match.sales.length > 0) {
      return say(`${match.sales.length} vente(s) conclue(s) trouvée(s) pour cette bouteille.`, `${match.sales.length} venta(s) cerrada(s) encontrada(s) para esta botella.`);
    }
    const parts: string[] = [say('Aucune vente conclue n\'a été trouvée pour cette bouteille dans les sources connectées.', 'No se ha encontrado ninguna venta cerrada para esta botella en las fuentes conectadas.')];
    if (shelf.length > 0) {
      parts.push(say(
        `${shelf.length} prix relevé(s) en magasin servent de repère : ce ne sont pas des ventes entre collectionneurs.`,
        `${shelf.length} precio(s) observado(s) en tienda sirven de referencia: no son ventas entre coleccionistas.`,
      ));
    }
    const maxEur = Math.max(0, ...shelf.filter((p) => p.currency === 'EUR').map((p) => p.price));
    if (shelf.length > 0 && maxEur < MIN_BOTTLE_PRICE_EUR) {
      parts.push(say(
        `Ses prix observés sont sous ${MIN_BOTTLE_PRICE_EUR} € : elle n'entre pas dans le marché suivi par Prestige Bottles (vins et champagnes ≥ ${MIN_BOTTLE_PRICE_EUR} €).`,
        `Sus precios observados están por debajo de ${MIN_BOTTLE_PRICE_EUR} €: no entra en el mercado que sigue Prestige Bottles (vinos y champagnes ≥ ${MIN_BOTTLE_PRICE_EUR} €).`,
      ));
    }
    if (missing > 0) {
      parts.push(say(
        `${missing} source(s) de ventes (enchères, bourses, plateformes) ne sont pas encore configurées : sans elles, aucune vente ne peut être retrouvée.`,
        `${missing} fuente(s) de ventas (subastas, bolsas, plataformas) aún no están configuradas: sin ellas, no se puede encontrar ninguna venta.`,
      ));
    }
    if (!request.barcode) parts.push(say('Rescannez la contre-étiquette pour enregistrer son code-barres.', 'Vuelve a escanear la contraetiqueta para registrar su código de barras.'));
    return parts.join(' ');
  }

  /**
   * Même vin et même millésime dans le référentiel, y compris sous le seuil
   * d'éligibilité. Millésime déjà retenu par le moteur (fiche bouteille) : ce
   * vin-là, s'il porte bien le millésime demandé ; `null` : le moteur n'a rien
   * retenu de sûr, aucun second rapprochement. Sinon `pickMarketWine` sur
   * TOUS les vins du millésime trouvés par la recherche (pas une page
   * tronquée), en écartant les vins voisins connus du référentiel.
   */
  private async findMarketWine(request: BottleMarketLookupRequest): Promise<MarketWineDetail | null> {
    if (request.wineVintageId === null) return null;
    if (request.wineVintageId) {
      const detail = await this.query.wineDetail(request.wineVintageId);
      return detail.wine.vintage === request.vintage ? detail : null;
    }
    const sameVintage: MarketWine[] = [];
    for (let page = 1; page <= LOOKUP_MAX_PAGES; page += 1) {
      const result = await this.query.listWines({
        search: request.name,
        vintage: request.vintage,
        eligibleOnly: false,
        pageSize: LOOKUP_PAGE_SIZE,
        page,
      });
      sameVintage.push(...result.items);
      if (result.items.length < LOOKUP_PAGE_SIZE || sameVintage.length >= result.total) break;
    }
    // Autres millésimes : noms des vins proches présents au marché (voisins à écarter).
    const allVintages = await this.query.listWines({ search: request.name, eligibleOnly: false, pageSize: LOOKUP_PAGE_SIZE });
    const known: KnownWine[] = [...REFERENTIEL_KNOWN, ...allVintages.items.map((item) => ({ name: item.wineName, producer: item.producerName }))];
    const best = pickMarketWine(sameVintage, request.name, request.vintage, { known });
    return best ? this.query.wineDetail(best.wineVintageId) : null;
  }

  private async shelfPrices(barcode: string | undefined): Promise<{ status: LookupSourceResult['status']; prices: ObservedShelfPrice[]; error?: string }> {
    if (!barcode) return { status: 'consultee', prices: [] };
    const base = envUrl('OPEN_PRICES_API_URL', 'https://prices.openfoodfacts.org/api/v1');
    const site = envValue('NEXT_PUBLIC_SITE_URL') ?? 'https://github.com/prestigebottles';
    const userAgent = envValue('OPEN_PRICES_USER_AGENT') ?? `PrestigeBottles/1.0 (${site}; cotes vins et champagnes)`;
    const params = new URLSearchParams({ product_code: barcode, order_by: '-date', size: '50' });
    try {
      const payload = await requestJson<{ items?: OpenPricesBarcodeItem[] }>(
        `${base}/prices?${params.toString()}`,
        { headers: { 'User-Agent': userAgent } },
        { fetch: this.options.fetch ?? ((input, init) => fetch(input, init)), sleep: (ms) => new Promise((r) => setTimeout(r, ms)), timeoutMs: 8_000, retries: 1 },
      );
      const prices = (payload.items ?? [])
        .filter((item) => !item.duplicate_of && Number(item.price) > 0 && item.date)
        .map((item): ObservedShelfPrice => ({
          id: String(item.id),
          price: Number(item.price),
          currency: (item.currency ?? 'EUR').toUpperCase(),
          date: String(item.date),
          venue: item.location?.osm_name ?? null,
          city: item.location?.osm_address_city ?? null,
          country: item.location?.osm_address_country_code ?? null,
          discounted: item.price_is_discounted === true,
          proofType: item.proof?.type ?? null,
          url: `https://prices.openfoodfacts.org/prices/${item.id}`,
        }));
      return { status: 'consultee', prices };
    } catch (error) {
      return { status: 'indisponible', prices: [], error: safeErrorMessage(error) };
    }
  }
}
