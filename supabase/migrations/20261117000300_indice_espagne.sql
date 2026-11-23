-- ════════════════════════════════════════════════════════════════════════════
-- Prestige Bottles — indice PB-ES et indices des régions espagnoles (#197)
--
-- Les vins espagnols ont quitté « Autre » (20261117000200) : PB-AUTRE ne mêle
-- plus Espagne, Italie et États-Unis, et chaque région espagnole forme sa
-- propre série (PB-RIOJA…). S'y ajoute PB-ES, tout le périmètre espagnol.
--
-- Une moyenne de une ou deux cotes n'est pas un indice : PB-ES et les séries
-- des régions espagnoles ne sont publiés qu'à partir de 3 cotes. Les séries
-- existantes (PB-ALL, régions françaises, PB-AUTRE) ne changent pas.
-- Même règle en mémoire : MemoryMarketStore.refreshIndices().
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
  inserted integer := 0;
begin
  with levels as (
    select 'PB-ALL'::text as index_code, avg(s.estimate_mid) as raw_level, count(*)::integer as constituents
    from public.wine_market_summary s
    where s.is_eligible and s.basis = 'ventes-comparables'
    union all
    select 'PB-' || upper(w.region::text), avg(s.estimate_mid), count(*)::integer
    from public.wine_market_summary s
    join public.wine_vintages v on v.id = s.wine_vintage_id
    join public.wines w on w.id = v.wine_id
    where s.is_eligible and s.basis = 'ventes-comparables'
    group by w.region
    having count(*) >= 3 or bool_and(w.country is distinct from 'ES')
    union all
    select 'PB-ES', avg(s.estimate_mid), count(*)::integer
    from public.wine_market_summary s
    join public.wine_vintages v on v.id = s.wine_vintage_id
    join public.wines w on w.id = v.wine_id
    where s.is_eligible and s.basis = 'ventes-comparables' and w.country = 'ES'
    having count(*) >= 3
  ),
  based as (
    select l.index_code, l.raw_level, l.constituents,
      coalesce((
        select p.raw_level from public.market_index_points p
        where p.index_code = l.index_code order by p.point_date asc limit 1
      ), l.raw_level) as base_level
    from levels l
    where l.raw_level is not null and l.constituents > 0
  )
  insert into public.market_index_points (index_code, point_date, value, raw_level, constituents)
  select b.index_code, p_date, round(b.raw_level / nullif(b.base_level, 0) * 100, 4), round(b.raw_level, 2), b.constituents
  from based b
  on conflict (index_code, point_date) do update
    set value = excluded.value, raw_level = excluded.raw_level,
        constituents = excluded.constituents, computed_at = now();
  get diagnostics inserted = row_count;
  return inserted;
end $$;

revoke all on function public.refresh_market_indices(date) from public, anon, authenticated;
