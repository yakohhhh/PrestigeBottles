-- ════════════════════════════════════════════════════════════════════════════
-- Prestige Bottles — 1/4 : référentiel vins & champagnes
--
-- Périmètre produit : uniquement des vins tranquilles et des champagnes /
-- effervescents. Les spiritueux sont exclus par construction (type énuméré).
-- Seuil de valeur : 50 € minimum par bouteille 75 cl (domaine `prix_eligible`).
-- ════════════════════════════════════════════════════════════════════════════

create extension if not exists pg_trgm with schema extensions;
create extension if not exists unaccent with schema extensions;

-- ─── Types ──────────────────────────────────────────────────────────────────

do $$ begin
  create type public.wine_type as enum (
    'vin_rouge', 'vin_blanc', 'vin_rose', 'vin_liquoreux', 'vin_effervescent', 'champagne'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.wine_region as enum (
    'Bordeaux', 'Bourgogne', 'Champagne', 'Rhone', 'Loire', 'Alsace', 'Languedoc', 'Provence', 'Autre'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.bottle_format as enum (
    'demi-bouteille', 'bouteille', 'magnum', 'double-magnum', 'jeroboam', 'rehoboam', 'mathusalem', 'imperiale'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.producer_kind as enum (
    'chateau', 'domaine', 'maison_champagne', 'negociant', 'cooperative', 'autre'
  );
exception when duplicate_object then null; end $$;

-- Prix éligible au site : 50 € minimum (équivalent bouteille 75 cl, TTC).
-- Pour changer le seuil : alter domain public.prix_eligible drop constraint … / add constraint …
do $$ begin
  create domain public.prix_eligible as numeric(12, 2)
    constraint prix_eligible_minimum check (value >= 50);
exception when duplicate_object then null; end $$;

-- Millésime sur 4 chiffres ou « NV » (non millésimé).
do $$ begin
  create domain public.millesime as text
    constraint millesime_format check (value ~ '^(\d{4}|NV)$');
exception when duplicate_object then null; end $$;

-- ─── Fonctions utilitaires ──────────────────────────────────────────────────

create or replace function public.immutable_unaccent(value text)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$ select extensions.unaccent('extensions.unaccent'::regdictionary, value) $$;

-- « Château d'Yquem 2015 » → « chateau-d-yquem-2015 » (même règle que slugify() côté TS).
create or replace function public.slugify(value text)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select trim(both '-' from regexp_replace(lower(public.immutable_unaccent(coalesce(value, ''))), '[^a-z0-9]+', '-', 'g'))
$$;

-- Clé de recherche normalisée : minuscules, sans accents ni ponctuation.
create or replace function public.normalize_wine_name(value text)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select trim(regexp_replace(regexp_replace(lower(public.immutable_unaccent(coalesce(value, ''))), '[^a-z0-9 ]', '', 'g'), '\s+', ' ', 'g'))
$$;

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- Administrateur = rôle posé dans app_metadata (jamais user_metadata, modifiable par l'utilisateur).
create or replace function public.is_admin()
returns boolean
language sql
stable
set search_path = ''
as $$ select coalesce((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin', false) $$;

-- ─── Producteurs (châteaux, domaines, maisons de champagne) ─────────────────

create table if not exists public.producers (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 200),
  slug text not null unique,
  kind public.producer_kind not null default 'autre',
  region public.wine_region not null default 'Autre',
  country text not null default 'FR' check (country ~ '^[A-Z]{2}$'),
  wikidata_id text unique check (wikidata_id ~ '^Q\d+$'),
  website text check (website ~ '^https://'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists producers_name_trgm on public.producers
  using gin (public.normalize_wine_name(name) extensions.gin_trgm_ops);

drop trigger if exists producers_touch on public.producers;
create trigger producers_touch before update on public.producers
  for each row execute function public.touch_updated_at();

-- ─── Appellations ───────────────────────────────────────────────────────────

create table if not exists public.appellations (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(name) between 1 and 200),
  slug text not null unique,
  region public.wine_region not null,
  country text not null default 'FR' check (country ~ '^[A-Z]{2}$'),
  -- AOC, AOP, DOCG, AVA… ; texte libre pour couvrir les pays.
  designation text,
  created_at timestamptz not null default now()
);

-- ─── Vins (cuvée d'un producteur) ───────────────────────────────────────────

create table if not exists public.wines (
  id uuid primary key default gen_random_uuid(),
  producer_id uuid not null references public.producers (id) on delete restrict,
  appellation_id uuid references public.appellations (id) on delete set null,
  -- Nom affiché complet : « Château Margaux », « Krug Grande Cuvée »…
  name text not null check (char_length(name) between 1 and 200),
  slug text not null unique,
  -- LWIN-7 (identifiant Liv-ex, licence Creative Commons).
  lwin7 text unique check (lwin7 ~ '^\d{7}$'),
  wine_type public.wine_type not null,
  region public.wine_region not null,
  country text not null default 'FR' check (country ~ '^[A-Z]{2}$'),
  -- « 1er Grand Cru Classé », « Grand Cru », « Prestige cuvée »…
  classification text,
  -- Faux : la référence est conservée mais n'est plus synchronisée.
  is_tracked boolean not null default true,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Un champagne est toujours rattaché à la région Champagne.
  constraint wines_champagne_region check (wine_type <> 'champagne' or region = 'Champagne')
);

create index if not exists wines_producer_idx on public.wines (producer_id);
create index if not exists wines_region_idx on public.wines (region, wine_type);
create index if not exists wines_name_trgm on public.wines
  using gin (public.normalize_wine_name(name) extensions.gin_trgm_ops);

drop trigger if exists wines_touch on public.wines;
create trigger wines_touch before update on public.wines
  for each row execute function public.touch_updated_at();

-- ─── Millésimes ─────────────────────────────────────────────────────────────

create table if not exists public.wine_vintages (
  id uuid primary key default gen_random_uuid(),
  wine_id uuid not null references public.wines (id) on delete cascade,
  vintage public.millesime not null,
  -- LWIN-11 = LWIN-7 + millésime (« 1000NV » pour un non millésimé).
  lwin11 text unique check (lwin11 ~ '^\d{7}(\d{4}|1000)$'),
  drink_from smallint check (drink_from between 1800 and 2200),
  drink_to smallint check (drink_to between 1800 and 2200),
  critic_score numeric(5, 2) check (critic_score between 0 and 100),
  critic_score_source text,
  critic_score_updated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (wine_id, vintage),
  constraint wine_vintages_window check (drink_from is null or drink_to is null or drink_from <= drink_to)
);

create index if not exists wine_vintages_vintage_idx on public.wine_vintages (vintage);

drop trigger if exists wine_vintages_touch on public.wine_vintages;
create trigger wine_vintages_touch before update on public.wine_vintages
  for each row execute function public.touch_updated_at();

-- ─── Recherche plein texte tolérante (accents, fautes de frappe) ────────────

create or replace function public.search_wines(query text, max_results integer default 20)
returns table (
  wine_id uuid,
  wine_name text,
  producer_name text,
  region public.wine_region,
  wine_type public.wine_type,
  similarity real
)
language sql
stable
set search_path = ''
as $$
  select w.id, w.name, p.name, w.region, w.wine_type,
         extensions.similarity(public.normalize_wine_name(w.name), public.normalize_wine_name(query)) as similarity
  from public.wines w
  join public.producers p on p.id = w.producer_id
  where public.normalize_wine_name(w.name) operator(extensions.%) public.normalize_wine_name(query)
     or public.normalize_wine_name(w.name) like '%' || public.normalize_wine_name(query) || '%'
  order by similarity desc, w.name
  limit least(greatest(max_results, 1), 100)
$$;

-- ─── RLS : lecture publique, écriture réservée au service (clé secrète) ─────

alter table public.producers enable row level security;
alter table public.appellations enable row level security;
alter table public.wines enable row level security;
alter table public.wine_vintages enable row level security;

drop policy if exists "producers lisibles" on public.producers;
create policy "producers lisibles" on public.producers for select to anon, authenticated using (true);
drop policy if exists "appellations lisibles" on public.appellations;
create policy "appellations lisibles" on public.appellations for select to anon, authenticated using (true);
drop policy if exists "wines lisibles" on public.wines;
create policy "wines lisibles" on public.wines for select to anon, authenticated using (true);
drop policy if exists "wine_vintages lisibles" on public.wine_vintages;
create policy "wine_vintages lisibles" on public.wine_vintages for select to anon, authenticated using (true);

-- Les administrateurs peuvent corriger le référentiel depuis l'interface.
drop policy if exists "producers admin" on public.producers;
create policy "producers admin" on public.producers for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "appellations admin" on public.appellations;
create policy "appellations admin" on public.appellations for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "wines admin" on public.wines;
create policy "wines admin" on public.wines for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "wine_vintages admin" on public.wine_vintages;
create policy "wine_vintages admin" on public.wine_vintages for all to authenticated using (public.is_admin()) with check (public.is_admin());
