import { envInt, envUrl, envValue } from '../env';
import { requestJson } from '../http';
import { regionFromText } from '../normalize';
import { producerKindFromName } from '../reference';
import type { ConnectorOutput, MarketConnector, ProducerRecord, SyncContext } from '../types';

interface SparqlBinding {
  [name: string]: { type: string; value: string } | undefined;
}

interface SparqlResponse {
  results?: { bindings?: SparqlBinding[] };
}

/**
 * Domaines viticoles (Q156362 « winery » et ses sous-classes, dont les
 * maisons de champagne) situés en France, plus les domaines étrangers
 * notables (≥ `minSitelinks` articles Wikipédia).
 */
export function wikidataQuery(limit: number, minSitelinks: number): string {
  return `
SELECT ?item ?itemLabel ?countryCode ?adminLabel ?description ?website ?links WHERE {
  ?item wdt:P31/wdt:P279* wd:Q156362 ;
        wdt:P17 ?country ;
        wikibase:sitelinks ?links .
  ?country wdt:P297 ?countryCode .
  FILTER(?country = wd:Q142 || ?links >= ${minSitelinks})
  OPTIONAL { ?item wdt:P131 ?admin . }
  OPTIONAL { ?item wdt:P856 ?website . FILTER(STRSTARTS(STR(?website), "https://")) }
  OPTIONAL { ?item schema:description ?description . FILTER(LANG(?description) = "fr") }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "fr,en". }
}
ORDER BY DESC(?links)
LIMIT ${limit}`.trim();
}

/** Résultats SPARQL → producteurs (un par entité, libellé réel uniquement). */
export function mapWikidataBindings(bindings: SparqlBinding[]): ProducerRecord[] {
  const byId = new Map<string, ProducerRecord>();
  for (const binding of bindings) {
    const uri = binding.item?.value ?? '';
    const id = uri.match(/(Q\d+)$/)?.[1];
    const name = binding.itemLabel?.value?.trim();
    // Sans libellé, le service renvoie l'identifiant lui-même : inutilisable.
    if (!id || !name || /^Q\d+$/.test(name) || name.length > 200) continue;
    const country = binding.countryCode?.value?.toUpperCase();
    const hints = [binding.adminLabel?.value, binding.description?.value, name].filter(Boolean).join(' ');
    // Sans pays, aucune région : un indice français ne suffit pas à classer un producteur.
    const region = country ? regionFromText(hints, country) : 'Autre';
    const unrecognized = country ? regionFromText(null, country) : 'Autre';
    const existing = byId.get(id);
    if (existing) {
      // Plusieurs P131 : on garde la première région reconnue.
      if (existing.region === unrecognized && region !== unrecognized) existing.region = region;
      continue;
    }
    byId.set(id, {
      name,
      wikidataId: id,
      country: country && /^[A-Z]{2}$/.test(country) ? country : undefined,
      region,
      kind: producerKindFromName(name, region),
      website: binding.website?.value ?? null,
    });
  }
  for (const record of byId.values()) record.kind = producerKindFromName(record.name, record.region);
  return [...byId.values()];
}

/** Connecteur `wikidata` : référentiel producteurs (CC0), jamais de prix. */
export class WikidataConnector implements MarketConnector {
  readonly id = 'wikidata';
  readonly phase = 'referentiel' as const;

  isConfigured(): boolean {
    return true;
  }

  missingConfiguration(): string[] {
    return [];
  }

  async fetch(ctx: SyncContext): Promise<ConnectorOutput> {
    const endpoint = envUrl('WIKIDATA_SPARQL_URL', 'https://query.wikidata.org/sparql');
    const query = wikidataQuery(envInt('WIKIDATA_LIMIT', 3000, 1, 20_000), envInt('WIKIDATA_MIN_SITELINKS', 8, 1, 100));
    const site = envValue('NEXT_PUBLIC_SITE_URL') ?? 'https://github.com/prestigebottles';
    // Politique Wikimedia : User-Agent descriptif avec moyen de contact.
    const userAgent = envValue('WIKIDATA_USER_AGENT') ?? `PrestigeBottlesBot/1.0 (${site}; référentiel producteurs de vin)`;
    const payload = await requestJson<SparqlResponse>(
      `${endpoint}?format=json&query=${encodeURIComponent(query)}`,
      { headers: { Accept: 'application/sparql-results+json', 'User-Agent': userAgent } },
      { fetch: ctx.fetch, sleep: ctx.sleep, deadline: ctx.deadline, timeoutMs: 45_000, retries: 2, backoffMs: 2_000 },
    );
    const bindings = payload.results?.bindings ?? [];
    const producers = mapWikidataBindings(bindings);
    return { itemsFetched: producers.length, producers, createProducers: true };
  }
}
