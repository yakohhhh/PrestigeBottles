-- ════════════════════════════════════════════════════════════════════════════
-- Prestige Bottles — indices recalculés depuis les cotes courantes (#252)
--
-- Constat : en production, 5 indices restaient à « 100 pts » (PB-ALL sur 29
-- vins, PB-BORDEAUX, PB-BOURGOGNE, PB-CHAMPAGNE, PB-AUTRE) alors qu'aucun
-- millésime n'a plus de cote : les ventes Waddington's ont été retirées
-- (#225), mais `refresh_market_indices()` ne faisait qu'ajouter des points et
-- ne supprimait jamais ceux d'un indice dont les vins avaient perdu leur cote.
--
-- Désormais :
-- - tout indice (PB-ALL, régions, PB-ES) n'est publié qu'à partir de 3 vins
--   cotés (`MIN_INDEX_CONSTITUENTS`, backend/src/market-data/contract.ts) :
--   une moyenne de une ou deux cotes n'est pas un indice (règle de #197
--   étendue à tous les indices) ;
-- - un indice qui n'atteint plus ce seuil perd toute sa série : la page Marché
--   affiche « indice indisponible : X vins cotés, 3 requis » au lieu d'un
--   « 100 pts » figé. Quand il revient, il repart en base 100.
-- Même règle en mémoire : MemoryMarketStore.refreshIndices().
--
-- La fonction est rejouée en fin de migration (nettoyage des points existants),
-- et le compteur `market_sources.observations_count` est recalculé sur les
-- seules observations actives (546 affichées pour faits-publics au lieu de 167).
--
-- Idempotent : rejouable sans effet de bord.
-- ════════════════════════════════════════════════════════════════════════════

create or replace function public.refresh_market_indices(p_date date default current_date)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  min_constituents constant integer := 3;
  published text[];
begin
  with levels as (
    select 'PB-ALL'::text as index_code, avg(s.estimate_mid) as raw_level, count(*)::integer as constituents
    from public.wine_market_summary s
    where s.is_eligible and s.basis = 'ventes-comparables'
    having count(*) >= min_constituents
    union all
    select 'PB-' || upper(w.region::text), avg(s.estimate_mid), count(*)::integer
    from public.wine_market_summary s
    join public.wine_vintages v on v.id = s.wine_vintage_id
    join public.wines w on w.id = v.wine_id
    where s.is_eligible and s.basis = 'ventes-comparables'
    group by w.region
    having count(*) >= min_constituents
    union all
    select 'PB-ES', avg(s.estimate_mid), count(*)::integer
    from public.wine_market_summary s
    join public.wine_vintages v on v.id = s.wine_vintage_id
    join public.wines w on w.id = v.wine_id
    where s.is_eligible and s.basis = 'ventes-comparables' and w.country = 'ES'
    having count(*) >= min_constituents
  ),
  based as (
    select l.index_code, l.raw_level, l.constituents,
      coalesce((
        select p.raw_level from public.market_index_points p
        where p.index_code = l.index_code order by p.point_date asc limit 1
      ), l.raw_level) as base_level
    from levels l
    where l.raw_level is not null and l.constituents > 0
  ),
  written as (
    insert into public.market_index_points (index_code, point_date, value, raw_level, constituents)
    select b.index_code, p_date, round(b.raw_level / nullif(b.base_level, 0) * 100, 4), round(b.raw_level, 2), b.constituents
    from based b
    on conflict (index_code, point_date) do update
      set value = excluded.value, raw_level = excluded.raw_level,
          constituents = excluded.constituents, computed_at = now()
    returning index_code
  )
  select coalesce(array_agg(index_code), '{}') into published from written;

  -- Indices sous le seuil : toute la série disparaît (plus de point figé).
  delete from public.market_index_points p
  where not (p.index_code = any (published));

  return cardinality(published);
end $$;

revoke all on function public.refresh_market_indices(date) from public, anon, authenticated;

-- Nettoyage des points existants (indices calculés sur des cotes retirées).
select public.refresh_market_indices();

-- Compteur des sources : observations actives seulement.
update public.market_sources s
set observations_count = (
  select count(*) from public.market_observations o
  where o.source_id = s.id and not o.excluded
)
where s.observations_count is distinct from (
  select count(*) from public.market_observations o
  where o.source_id = s.id and not o.excluded
);

comment on column public.market_sources.observations_count is
  'Nombre d''observations actives (non exclues) écrites par la source.';
