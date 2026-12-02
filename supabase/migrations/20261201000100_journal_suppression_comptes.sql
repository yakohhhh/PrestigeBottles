-- ════════════════════════════════════════════════════════════════════════════
-- Prestige Bottles — journal des suppressions de compte (#262)
--
-- Une ligne par compte supprimé, écrite dans la même transaction que la
-- suppression (application ou tableau de bord Supabase). Aucune donnée
-- personnelle : ni identifiant de compte, ni e-mail, ni adresse IP.
--
-- Les données du compte sont effacées par les `on delete cascade` vers
-- `auth.users`. Lecture réservée au serveur (RLS active, aucune politique).
--
-- Le même déclencheur efface les lignes du journal d'authentification de
-- Supabase (`auth.audit_log_entries`) qui nomment le compte : GoTrue y écrit
-- l'identifiant et l'e-mail à chaque inscription, connexion et suppression (y
-- compris la ligne « user_deleted », écrite juste avant la suppression dans la
-- même transaction), sans clé étrangère vers `auth.users`. Sans cela, l'e-mail
-- d'un compte supprimé resterait dans la base active.
--
-- Idempotente : rejouable sans effet de bord.
-- ════════════════════════════════════════════════════════════════════════════

create table if not exists public.account_audit_log (
  id uuid primary key default gen_random_uuid(),
  event text not null check (event in ('compte_supprime')),
  occurred_at timestamptz not null default now()
);

alter table public.account_audit_log enable row level security;
revoke all on public.account_audit_log from public, anon, authenticated;
grant select on public.account_audit_log to service_role;

create or replace function public.log_account_deletion()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.account_audit_log (event) values ('compte_supprime');
  -- Journal d'authentification de Supabase : lignes qui nomment le compte supprimé.
  begin
    delete from auth.audit_log_entries e
    where e.payload->>'actor_id' = old.id::text
      or e.payload->'traits'->>'user_id' = old.id::text
      or (old.email is not null and (e.payload->>'actor_username' = old.email or e.payload->'traits'->>'user_email' = old.email));
  exception when insufficient_privilege or undefined_table then
    -- Ne jamais bloquer une suppression de compte : le défaut est signalé dans les journaux Postgres.
    raise warning 'Journal d''authentification non purgé pour un compte supprimé (%)', sqlerrm;
  end;
  return null;
end $$;

revoke all on function public.log_account_deletion() from public, anon, authenticated;

drop trigger if exists on_auth_user_deleted on auth.users;
create trigger on_auth_user_deleted after delete on auth.users
  for each row execute function public.log_account_deletion();
