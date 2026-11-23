#!/usr/bin/env node
/**
 * Génère `supabase/seed/referentiel.sql` depuis la source unique de vérité
 * `backend/src/market-data/referentiel.data.ts` (aussi chargée par le
 * stockage en mémoire quand Supabase n'est pas configuré).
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
const seedPath = resolve(root, 'supabase/seed/referentiel.sql');

// Le backend est en CommonJS : Node signale qu'il relit le module en ESM (sans effet ici).
const emitWarning = process.emitWarning.bind(process);
process.emitWarning = (warning, ...args) => {
  const code = typeof args[0] === 'object' ? args[0]?.code : args[1];
  if (code === 'MODULE_TYPELESS_PACKAGE_JSON' || String(warning).includes('MODULE_TYPELESS_PACKAGE_JSON')) return;
  emitWarning(warning, ...args);
};
const { APPELLATION_GROUPS, PRODUCER_GROUPS, WINE_GROUPS } = await import(pathToFileURL(dataPath).href);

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
-- FICHIER GÉNÉRÉ depuis backend/src/market-data/referentiel.data.ts
-- (\`node scripts/generate-referentiel-seed.mjs\`) : ne pas éditer à la main.
--
-- Idempotent : \`on conflict do nothing\` partout ; rejouable sans effet de bord.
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
-- \`nv_allowed\` : cuvée multi-millésime vendue sans millésime (NV) par le
-- producteur, hors champagnes (contrôle de cohérence, #73).

insert into public.wines (producer_id, appellation_id, name, slug, wine_type, region, country, classification, metadata)
select p.id, a.id, v.name, public.slugify(v.name), v.wine_type::public.wine_type, v.region::public.wine_region,
       v.country, v.classification, jsonb_build_object('aliases', v.aliases, 'nv_allowed', v.nv_allowed, 'source', 'seed-referentiel')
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
  w.nvAllowed === true ? 'true' : 'false',
])}
) as v(producer, name, appellation, wine_type, region, country, classification, aliases, nv_allowed)
join public.producers p on p.slug = public.slugify(v.producer)
left join public.appellations a on a.slug = public.slugify(v.appellation)
on conflict do nothing;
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
    `supabase/seed/referentiel.sql généré : ${count(APPELLATION_GROUPS)} appellations, ${count(PRODUCER_GROUPS)} producteurs, ${count(WINE_GROUPS)} vins`,
  );
}
