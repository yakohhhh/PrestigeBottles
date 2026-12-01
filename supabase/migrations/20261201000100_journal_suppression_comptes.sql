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
  return null;
end $$;

revoke all on function public.log_account_deletion() from public, anon, authenticated;

drop trigger if exists on_auth_user_deleted on auth.users;
create trigger on_auth_user_deleted after delete on auth.users
  for each row execute function public.log_account_deletion();
