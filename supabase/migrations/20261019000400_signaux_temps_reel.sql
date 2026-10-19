-- ════════════════════════════════════════════════════════════════════════════
-- Prestige Bottles — signaux temps réel sans données privées (revue PR #179)
--
-- Diffuser `marketplace_listings` par Realtime enverrait la ligne brute aux
-- visiteurs anonymes, y compris `seller_id` et `cellar_bottle_id` : la RLS
-- filtre les lignes, pas les colonnes. Et un produit désactivé n'est plus
-- visible par la RLS anonyme : sa désactivation n'atteindrait jamais le
-- catalogue ouvert.
--
-- Les navigateurs écoutent donc `realtime_signals` (un sujet, une date) et
-- rechargent par l'API, qui masque déjà les champs privés.
-- ════════════════════════════════════════════════════════════════════════════

create table if not exists public.realtime_signals (
  topic text primary key check (topic in ('annonces', 'catalogue')),
  changed_at timestamptz not null default now()
);

insert into public.realtime_signals (topic) values ('annonces'), ('catalogue')
on conflict (topic) do nothing;

alter table public.realtime_signals enable row level security;

drop policy if exists "signaux lisibles" on public.realtime_signals;
create policy "signaux lisibles" on public.realtime_signals for select to anon, authenticated using (true);

create or replace function public.touch_realtime_signal()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.realtime_signals set changed_at = now() where topic = tg_argv[0];
  return null;
end $$;

revoke all on function public.touch_realtime_signal() from public, anon, authenticated;

drop trigger if exists marketplace_listings_signal on public.marketplace_listings;
create trigger marketplace_listings_signal after insert or update or delete on public.marketplace_listings
  for each statement execute function public.touch_realtime_signal('annonces');

drop trigger if exists products_signal on public.products;
create trigger products_signal after insert or update or delete on public.products
  for each statement execute function public.touch_realtime_signal('catalogue');

do $$
begin
  if exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'marketplace_listings'
  ) then
    alter publication supabase_realtime drop table public.marketplace_listings;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'realtime_signals'
  ) then
    alter publication supabase_realtime add table public.realtime_signals;
  end if;
end $$;
