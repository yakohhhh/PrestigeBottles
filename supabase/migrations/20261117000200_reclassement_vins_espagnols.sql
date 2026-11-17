-- ════════════════════════════════════════════════════════════════════════════
-- Prestige Bottles — reclassement des vins espagnols hors de « Autre » (#197)
--
-- Suite de 20261117000100_regions_espagne.sql (valeurs de l'enum, qui ne
-- peuvent pas servir dans la transaction qui les ajoute). Décision et codes :
-- docs/taxonomie-regions.md ; libellés : backend/src/shared/regions.ts.
--
-- Ne touche que des lignes en « Autre » :
-- - référentiel (pays connu) : tout vin, producteur ou appellation espagnol
--   reçoit sa région, à défaut « EspagneAutre » ;
-- - données des membres (caves, annonces, catalogue ; sans pays) : région du
--   vin lié au référentiel, sinon indices du nom et de l'appellation ; sans
--   indice espagnol, la ligne reste en « Autre ».
--
-- Retour arrière : supabase/rollback/20261117000200_reclassement_vins_espagnols.down.sql
-- Contrôle : supabase/checks/197_vins_espagnols_hors_autre.sql (attendu : 0 ligne).
--
-- Idempotent : rejouable sans effet de bord.
-- ════════════════════════════════════════════════════════════════════════════

-- Indices de région repris de REGION_HINTS (backend/src/market-data/normalize.ts) :
-- les DO de Castille-et-León (Ribera, Toro, Bierzo) avant la mention générique.
-- Fonction de session : elle disparaît à la fin de la migration.
create or replace function pg_temp.region_espagnole(texte text)
returns public.wine_region
language sql
immutable
as $$
  select (case
    when t ~ '\mrioja\M' then 'Rioja'
    when t ~ '\mribera del duero\M' then 'RiberaDelDuero'
    when t ~ '\m(priorat|priorato)\M' then 'Priorat'
    when t ~ '\mtoro\M' then 'Toro'
    when t ~ '\mbierzo\M' then 'Bierzo'
    when t ~ '\mcastilla (y )?leon\M' then 'CastillaYLeon'
    when t ~ '\m(jerez|xeres|sherry|manzanilla|sanlucar de barrameda)\M' then 'Jerez'
    when t ~ '\mcava\M' then 'Cava'
    when t ~ '\mpenedes\M' then 'Penedes'
    when t ~ '\m(espana|espagne|spain)\M' then 'EspagneAutre'
  end)::public.wine_region
  from (select replace(public.slugify(texte), '-', ' ') as t) as normalise
$$;

-- ─── Référentiel ────────────────────────────────────────────────────────────

update public.appellations
set region = coalesce(pg_temp.region_espagnole(name), 'EspagneAutre')
where country = 'ES' and region = 'Autre';

-- Vin : son appellation, puis son nom, puis son producteur.
update public.wines w
set region = coalesce(
  (select pg_temp.region_espagnole(a.name) from public.appellations a where a.id = w.appellation_id),
  pg_temp.region_espagnole(w.name),
  (select pg_temp.region_espagnole(p.name) from public.producers p where p.id = w.producer_id),
  'EspagneAutre')
where w.country = 'ES' and w.region = 'Autre';

-- Artadi a quitté la DOCa Rioja en 2015 : pas d'appellation, région Rioja
-- (vignoble de Laguardia), comme dans referentiel.data.ts.
update public.wines set region = 'Rioja'
where slug = 'artadi-vina-el-pison' and region = 'EspagneAutre';

-- Producteur : la région la plus fréquente de ses vins, sinon son nom.
update public.producers p
set region = coalesce(
  (select w.region from public.wines w
   where w.producer_id = p.id and w.region not in ('Autre', 'EspagneAutre')
   group by w.region order by count(*) desc, w.region limit 1),
  pg_temp.region_espagnole(p.name),
  'EspagneAutre')
where p.country = 'ES' and p.region = 'Autre';

-- ─── Données des membres et catalogue ───────────────────────────────────────

update public.cellar_bottles b
set region = r.region
from (
  select b2.id, coalesce(
    (select w.region from public.wine_vintages v join public.wines w on w.id = v.wine_id
     where v.id = b2.wine_vintage_id and w.country = 'ES'),
    (select w.region from public.wines w where w.slug = public.slugify(b2.nom) and w.country = 'ES'),
    pg_temp.region_espagnole(b2.appellation || ' ' || b2.nom)) as region
  from public.cellar_bottles b2
  where b2.region = 'Autre'
) r
where r.id = b.id and r.region is not null;

update public.marketplace_listings l
set region = r.region
from (
  select l2.id, coalesce(
    (select w.region from public.wine_vintages v join public.wines w on w.id = v.wine_id
     where v.id = l2.wine_vintage_id and w.country = 'ES'),
    pg_temp.region_espagnole(l2.title)) as region
  from public.marketplace_listings l2
  where l2.region = 'Autre'
) r
where r.id = l.id and r.region is not null;

update public.products p
set region = r.region
from (
  select p2.id, coalesce(
    (select w.region from public.wine_vintages v join public.wines w on w.id = v.wine_id
     where v.id = p2.wine_vintage_id and w.country = 'ES'),
    pg_temp.region_espagnole(p2.brand || ' ' || p2.name)) as region
  from public.products p2
  where p2.region = 'Autre'
) r
where r.id = p.id and r.region is not null;
