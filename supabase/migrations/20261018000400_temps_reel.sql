-- ════════════════════════════════════════════════════════════════════════════
-- Prestige Bottles — 4/4 : synchronisation temps réel (Supabase Realtime)
--
-- Les tables ci-dessous diffusent leurs changements (INSERT/UPDATE/DELETE).
-- Realtime applique la RLS de chaque abonné : un visiteur ne reçoit que les
-- données publiques, un membre ne reçoit que sa propre cave.
-- ════════════════════════════════════════════════════════════════════════════

do $$
declare
  t text;
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
  foreach t in array array[
    'market_observations', 'wine_market_summary', 'market_index_points', 'market_sources', 'sync_runs',
    'products', 'marketplace_listings', 'cellar_bottles', 'price_alerts'
  ] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- Les UPDATE/DELETE transmettent l'ancienne ligne complète (utile au client
-- pour retirer une bouteille ou une annonce sans recharger la liste).
alter table public.cellar_bottles replica identity full;
alter table public.marketplace_listings replica identity full;
alter table public.products replica identity full;
