#!/usr/bin/env node
/**
 * Génère `supabase/seed/referentiel.sql` depuis la source unique de vérité
 * `backend/src/market-data/referentiel.data.ts` (aussi chargée par le
 * stockage en mémoire quand Supabase n'est pas configuré) et les indications
 * géographiques espagnoles de `backend/src/market-data/ig-espagne.data.ts`.
 *
 *   node scripts/generate-referentiel-seed.mjs          # écrit le fichier
 *   node scripts/generate-referentiel-seed.mjs --check  # échoue s'il diffère
 *
 * Node ≥ 22.18 / 23.6 lit le module TypeScript directement (types retirés).
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dataPath = resolve(root, 'backend/src/market-data/referentiel.data.ts');
const igPath = resolve(root, 'backend/src/market-data/ig-espagne.data.ts');
const seedPath = resolve(root, 'supabase/seed/referentiel.sql');

// Le backend est en CommonJS : Node signale qu'il relit le module en ESM (sans effet ici).
const emitWarning = process.emitWarning.bind(process);
process.emitWarning = (warning, ...args) => {
  const code = typeof args[0] === 'object' ? args[0]?.code : args[1];
  if (code === 'MODULE_TYPELESS_PACKAGE_JSON' || String(warning).includes('MODULE_TYPELESS_PACKAGE_JSON')) return;
  emitWarning(warning, ...args);
};
const { APPELLATION_GROUPS, PRODUCER_GROUPS, WINE_GROUPS } = await import(pathToFileURL(dataPath).href);
const { IG_ESPAGNE, IG_ESPAGNE_SOURCE } = await import(pathToFileURL(igPath).href);

/** Littéral SQL : chaîne échappée ou `null`. */
const literal = (value) => (value === null || value === undefined ? 'null' : `'${String(value).replace(/'/g, "''")}'`);
const textArray = (values) => (values.length ? `array[${values.map(literal).join(', ')}]` : 'array[]::text[]');

/** Lignes `values` groupées (commentaire par groupe), virgule sauf sur la dernière. */
function valuesBlock(groups, toTuple) {
  const total = groups.reduce((sum, group) => sum + group.items.length, 0);
  const lines = [];
  let index = 0;
  for (const group of groups) {
    lines.push(`  -- ${group.label}`);
    for (const item of group.items) {
      index += 1;
      lines.push(`  (${toTuple(item).join(', ')})${index < total ? ',' : ''}`);
    }
  }
  return lines.join('\n');
}

const RULE = '-- ════════════════════════════════════════════════════════════════════════════';

const sql = `${RULE}
-- Prestige Bottles — référentiel de départ (gabarit, AUCUN prix)
--
-- Appellations, producteurs et cuvées notoires qui s'échangent habituellement
-- au-dessus de 50 € la bouteille. Uniquement des faits publics : nom, région,
-- pays, type, classement officiel quand il existe. Aucun prix, aucune note,
-- aucun code LWIN (renseigné ensuite par l'import LWIN officiel), aucun
-- identifiant Wikidata (renseigné par le connecteur Wikidata).
--
-- FICHIER GÉNÉRÉ depuis backend/src/market-data/referentiel.data.ts et
-- ig-espagne.data.ts (\`node scripts/generate-referentiel-seed.mjs\`) : ne pas
-- éditer à la main.
--
-- Idempotent : \`on conflict do nothing\` (indications géographiques : mises à
-- jour depuis le registre) ; rejouable sans effet de bord.
-- Application : \`psql "$DATABASE_URL" -f supabase/seed/referentiel.sql\`
-- (ou SQL editor Supabase), après les migrations.
${RULE}

-- ─── Appellations ───────────────────────────────────────────────────────────

insert into public.appellations (name, slug, region, country, designation)
select v.name, public.slugify(v.name), v.region::public.wine_region, v.country, v.designation
from (values
${valuesBlock(APPELLATION_GROUPS, (a) => [literal(a.name), literal(a.region), literal(a.country), literal(a.designation)])}
) as v(name, region, country, designation)
on conflict do nothing;

-- ─── Producteurs ────────────────────────────────────────────────────────────

insert into public.producers (name, slug, kind, region, country)
select v.name, public.slugify(v.name), v.kind::public.producer_kind, v.region::public.wine_region, v.country
from (values
${valuesBlock(PRODUCER_GROUPS, (p) => [literal(p.name), literal(p.kind), literal(p.region), literal(p.country)])}
) as v(name, kind, region, country)
on conflict do nothing;

-- ─── Vins (cuvées) ──────────────────────────────────────────────────────────
-- \`aliases\` : libellés usuels des catalogues de ventes, utilisés par
-- l'appariement exact du pipeline d'ingestion (wines.metadata.aliases).
-- \`agingMention\` : mention de vieillissement des vins espagnols (joven,
-- roble, crianza, reserva, gran_reserva), discriminante dans l'appariement
-- (wines.metadata.agingMention, omise si le vin n'en porte pas).
-- \`nv_allowed\` : cuvée multi-millésime vendue sans millésime (NV) par le
-- producteur, hors champagnes (contrôle de cohérence, #73).

insert into public.wines (producer_id, appellation_id, name, slug, wine_type, region, country, classification, metadata)
select p.id, a.id, v.name, public.slugify(v.name), v.wine_type::public.wine_type, v.region::public.wine_region,
       v.country, v.classification,
       jsonb_strip_nulls(jsonb_build_object('aliases', v.aliases, 'agingMention', v.aging_mention, 'nv_allowed', v.nv_allowed, 'source', 'seed-referentiel'))
from (values
${valuesBlock(WINE_GROUPS, (w) => [
  literal(w.producer),
  literal(w.name),
  literal(w.appellation),
  literal(w.wineType),
  literal(w.region),
  literal(w.country),
  literal(w.classification),
  textArray(w.aliases),
  literal(w.agingMention),
  w.nvAllowed === true ? 'true' : 'false',
])}
) as v(producer, name, appellation, wine_type, region, country, classification, aliases, aging_mention, nv_allowed)
join public.producers p on p.slug = public.slugify(v.producer)
left join public.appellations a on a.slug = public.slugify(v.appellation)
on conflict do nothing;

-- ─── Indications géographiques espagnoles (vins) ────────────────────────────
-- ${IG_ESPAGNE.length} AOP / IGP de vin enregistrées (registre eAmbrosia de l'UE), relevé du
-- ${IG_ESPAGNE_SOURCE.retrievedAt} ; terme traditionnel : liste du MAPA du ${IG_ESPAGNE_SOURCE.mapaUpdatedAt}.
-- Voir docs/referentiel-espagne.md.

insert into public.geographical_indications
  (country, name, gi_type, traditional_term, file_number, eambrosia_id, community, source_url, retrieved_at,
   national_list_url, national_list_updated_at)
select 'ES', v.name, v.gi_type, v.traditional_term, v.file_number, v.eambrosia_id, v.community,
       ${literal(IG_ESPAGNE_SOURCE.url)}, date ${literal(IG_ESPAGNE_SOURCE.retrievedAt)},
       ${literal(IG_ESPAGNE_SOURCE.mapaUrl)}, date ${literal(IG_ESPAGNE_SOURCE.mapaUpdatedAt)}
from (values
${valuesBlock([{ label: 'eAmbrosia × MAPA', items: IG_ESPAGNE }], (ig) => [
  literal(ig.name),
  literal(ig.type),
  literal(ig.mapaTerm),
  literal(ig.fileNumber),
  literal(ig.eambrosiaId),
  literal(ig.community),
])}
) as v(name, gi_type, traditional_term, file_number, eambrosia_id, community)
on conflict (file_number) do update
set name = excluded.name, gi_type = excluded.gi_type, traditional_term = excluded.traditional_term,
    eambrosia_id = excluded.eambrosia_id, community = excluded.community,
    source_url = excluded.source_url, retrieved_at = excluded.retrieved_at,
    national_list_url = excluded.national_list_url, national_list_updated_at = excluded.national_list_updated_at;
`;

if (process.argv.includes('--check')) {
  const current = readFileSync(seedPath, 'utf8');
  if (current !== sql) {
    console.error('supabase/seed/referentiel.sql diffère de referentiel.data.ts : relancez node scripts/generate-referentiel-seed.mjs');
    process.exit(1);
  }
  console.log('referentiel.sql à jour');
} else {
  writeFileSync(seedPath, sql);
  const count = (groups) => groups.reduce((sum, group) => sum + group.items.length, 0);
  console.log(
    `supabase/seed/referentiel.sql généré : ${count(APPELLATION_GROUPS)} appellations, ${count(PRODUCER_GROUPS)} producteurs, ${count(WINE_GROUPS)} vins, ${IG_ESPAGNE.length} indications géographiques espagnoles`,
  );
}
