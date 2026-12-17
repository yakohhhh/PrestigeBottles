-- ════════════════════════════════════════════════════════════════════════════
-- Prestige Bottles — limites de débit partagées entre instances (#211)
--
-- Les limiteurs en mémoire repartent à zéro à chaque démarrage à froid et
-- sont propres à chaque instance Vercel. Les quotas coûteux (scan, requête IA,
-- connexion) sont comptés ici, une ligne par client et par fenêtre, pour le
-- backend embarqué comme pour NestJS (`backend/src/common/shared-rate-limit.ts`).
--
-- `key` est une empreinte HMAC (portée + utilisateur ou IP) : aucune adresse
-- IP ni identifiant en clair. Les lignes expirées depuis plus d'une heure sont
-- effacées à chaque appel. Lecture et écriture réservées au serveur (RLS
-- active, aucune politique).
--
-- Idempotente : rejouable sans effet de bord.
-- ════════════════════════════════════════════════════════════════════════════

create table if not exists public.rate_limit_hits (
  key text primary key,
  hits integer not null,
  expires_at timestamptz not null
);

create index if not exists rate_limit_hits_expires_at_idx on public.rate_limit_hits (expires_at);

alter table public.rate_limit_hits enable row level security;
revoke all on public.rate_limit_hits from public, anon, authenticated;
grant select, insert, update, delete on public.rate_limit_hits to service_role;

-- Compte un appel et renvoie le total de la fenêtre en cours. L'upsert prend un
-- verrou sur la ligne : deux instances simultanées ne peuvent pas lire le même total.
create or replace function public.hit_rate_limit(p_key text, p_window_seconds integer)
returns table (hit_count integer, retry_after_seconds integer)
language plpgsql
set search_path = ''
as $$
begin
  delete from public.rate_limit_hits where expires_at < now() - interval '1 hour';
  return query
    insert into public.rate_limit_hits as r (key, hits, expires_at)
    values (p_key, 1, now() + make_interval(secs => p_window_seconds))
    on conflict (key) do update set
      hits = case when r.expires_at <= now() then 1 else r.hits + 1 end,
      expires_at = case when r.expires_at <= now() then excluded.expires_at else r.expires_at end
    returning r.hits, greatest(1, ceil(extract(epoch from r.expires_at - now())))::integer;
end $$;

revoke all on function public.hit_rate_limit(text, integer) from public, anon, authenticated;
grant execute on function public.hit_rate_limit(text, integer) to service_role;
