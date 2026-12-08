-- Page Marché (#260) : compteur d'adjudications par région pour les onglets
-- « pays, puis région » (France, Espagne et leurs régions de la taxonomie).
--
-- PostgREST n'agrège pas sans `db-aggregates-enabled` et plafonne une lecture
-- à 1 000 lignes : le décompte se fait donc en SQL. Lecture seule, sous les
-- droits de l'appelant (RLS de `market_observations` et des tables du
-- référentiel, toutes lisibles publiquement). Idempotente.

create or replace function public.auction_region_counts()
returns table (region public.wine_region, auctions bigint)
language sql
stable
security invoker
set search_path = ''
as $$
  select a.region, count(*)::bigint
  from public.auction_results a
  group by a.region
$$;

comment on function public.auction_region_counts() is
  'Adjudications (enchere_marteau, enchere_frais_inclus, non exclues) par région : compteurs des onglets de la page Marché (#260).';

revoke all on function public.auction_region_counts() from public;
grant execute on function public.auction_region_counts() to anon, authenticated, service_role;
