-- ════════════════════════════════════════════════════════════════════════════
-- Prestige Bottles — indicateurs du pilote, comptés côté serveur (#161)
--
-- Un compteur par jour et par événement (scan, lecture par code-barres ou par
-- étiquette, cote, abstention, correction…), sans identifiant d'utilisateur, sans
-- IP, sans traceur tiers : ils alimentent #86 et #70. Écriture par le serveur
-- seul (RLS active, aucune politique) ; lecture par l'écran d'administration.
--
-- Idempotente : rejouable sans effet de bord.
-- ════════════════════════════════════════════════════════════════════════════

create table if not exists public.pilot_event_counts (
  day date not null,
  event text not null check (event in ('scan', 'lecture_code_barres', 'lecture_etiquette', 'a_valider', 'cote', 'abstention', 'correction')),
  total integer not null default 0,
  primary key (day, event)
);

alter table public.pilot_event_counts enable row level security;
revoke all on public.pilot_event_counts from public, anon, authenticated;
grant select, insert, update on public.pilot_event_counts to service_role;

-- Ajoute un lot d'événements en un seul appel ; le jour est le jour UTC.
create or replace function public.record_pilot_events(p_events text[])
returns void
language sql
set search_path = ''
as $$
  insert into public.pilot_event_counts as c (day, event, total)
  select (now() at time zone 'utc')::date, e, count(*)::integer
  from unnest(p_events) as e
  group by e
  on conflict (day, event) do update set total = c.total + excluded.total;
$$;

revoke all on function public.record_pilot_events(text[]) from public, anon, authenticated;
grant execute on function public.record_pilot_events(text[]) to service_role;
