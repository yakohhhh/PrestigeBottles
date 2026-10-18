-- ════════════════════════════════════════════════════════════════════════════
-- Prestige Bottles — 3/4 : catalogue, caves, rapports, paniers, annonces
--
-- Les données personnelles sont isolées par utilisateur (RLS sur auth.uid()).
-- Le backend écrit avec la clé secrète du projet et filtre lui aussi par
-- propriétaire : la RLS reste une seconde barrière pour tout accès direct.
-- ════════════════════════════════════════════════════════════════════════════

do $$ begin
  create type public.listing_status as enum ('brouillon', 'active', 'reservee', 'vendue', 'retiree');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.report_status as enum ('auto', 'en-attente-expert', 'certifie-expert', 'rejete-expert');
exception when duplicate_object then null; end $$;

-- ─── Profils ────────────────────────────────────────────────────────────────

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 120),
  preferences jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists profiles_touch on public.profiles;
create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, left(coalesce(new.raw_user_meta_data ->> 'name', new.raw_user_meta_data ->> 'full_name', ''), 120))
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ─── Catalogue (vins & champagnes uniquement, 50 € minimum) ─────────────────

create table if not exists public.categories (
  id text primary key,
  name text not null,
  slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  image text,
  parent_id text references public.categories (id) on delete restrict,
  position smallint not null default 0
);

insert into public.categories (id, name, slug, parent_id, position) values
  ('cat-vins', 'Vins', 'vins', null, 1),
  ('cat-vins-rouges', 'Vins rouges', 'vins-rouges', 'cat-vins', 1),
  ('cat-vins-blancs', 'Vins blancs', 'vins-blancs', 'cat-vins', 2),
  ('cat-vins-liquoreux', 'Vins liquoreux', 'vins-liquoreux', 'cat-vins', 3),
  ('cat-champagnes', 'Champagnes', 'champagnes', null, 2),
  ('cat-champagnes-millesimes', 'Champagnes millésimés', 'champagnes-millesimes', 'cat-champagnes', 1),
  ('cat-champagnes-non-millesimes', 'Champagnes non millésimés', 'champagnes-non-millesimes', 'cat-champagnes', 2)
on conflict (id) do update set name = excluded.name, slug = excluded.slug, parent_id = excluded.parent_id, position = excluded.position;

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 200),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  description text not null check (char_length(description) between 1 and 5000),
  price public.prix_eligible not null,
  compare_at_price numeric(12, 2),
  images text[] not null default '{}' check (cardinality(images) <= 10),
  category text not null references public.categories (slug) on update cascade,
  subcategory text references public.categories (slug) on update cascade,
  brand text not null check (char_length(brand) between 1 and 200),
  volume integer not null default 750 check (volume between 187 and 30000),
  alcohol_percentage numeric(4, 1) not null check (alcohol_percentage between 0 and 22),
  vintage public.millesime not null,
  region public.wine_region not null,
  stock integer not null default 0 check (stock >= 0),
  is_active boolean not null default true,
  wine_vintage_id uuid references public.wine_vintages (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint products_vins_champagnes check (category in ('vins', 'champagnes')),
  constraint products_compare_at check (compare_at_price is null or compare_at_price > price)
);

create index if not exists products_listing_idx on public.products (is_active, category, created_at desc);
create index if not exists products_name_trgm on public.products
  using gin (public.normalize_wine_name(name || ' ' || brand) extensions.gin_trgm_ops);

drop trigger if exists products_touch on public.products;
create trigger products_touch before update on public.products
  for each row execute function public.touch_updated_at();

-- ─── Cave personnelle ───────────────────────────────────────────────────────

create table if not exists public.cellar_bottles (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  wine_vintage_id uuid references public.wine_vintages (id) on delete set null,
  nom text not null check (char_length(nom) between 1 and 200),
  appellation text not null default '' check (char_length(appellation) <= 200),
  region public.wine_region not null default 'Autre',
  millesime public.millesime not null,
  quantite integer not null check (quantite between 1 and 10000),
  valeur_unitaire numeric(12, 2) not null default 0 check (valeur_unitaire >= 0),
  confiance smallint not null default 0 check (confiance between 0 and 100),
  liquidite smallint not null default 0 check (liquidite between 0 and 100),
  tendance_12m numeric(8, 2) not null default 0,
  color text check (color in ('Rouge', 'Blanc', 'Rose', 'Effervescent')),
  -- État & provenance (#71) : ullage, OWC, étiquette, capsule, stockage.
  condition jsonb,
  -- Garde (#85) : domicile, entrepôt pro, sous douane.
  custody jsonb,
  added_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists cellar_bottles_owner_idx on public.cellar_bottles (owner_id, added_at desc);
create index if not exists cellar_bottles_vintage_idx on public.cellar_bottles (wine_vintage_id);

drop trigger if exists cellar_bottles_touch on public.cellar_bottles;
create trigger cellar_bottles_touch before update on public.cellar_bottles
  for each row execute function public.touch_updated_at();

-- Historique versionné des valorisations d'une bouteille (#72).
create table if not exists public.bottle_valuation_versions (
  id uuid primary key default gen_random_uuid(),
  bottle_id uuid not null references public.cellar_bottles (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  version integer not null check (version >= 1),
  recorded_at timestamptz not null default now(),
  last_confirmed_at timestamptz not null default now(),
  inputs_hash text not null,
  evidence_hash text not null,
  basis text not null,
  estimated_low numeric(12, 2) not null,
  estimated_mid numeric(12, 2) not null,
  estimated_high numeric(12, 2) not null,
  condition_multiplier numeric(6, 4) not null default 1,
  sources text[] not null default '{}',
  comparable_refs text[] not null default '{}',
  fallback_reason text,
  unique (bottle_id, version)
);

create index if not exists bottle_valuation_versions_owner_idx on public.bottle_valuation_versions (owner_id, bottle_id);

-- ─── Rapports de valorisation (#78) ─────────────────────────────────────────

create table if not exists public.valuation_reports (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  requested_by_email text not null,
  lines jsonb not null default '[]'::jsonb,
  total_market_value numeric(14, 2) not null default 0,
  expert_threshold numeric(14, 2) not null,
  status public.report_status not null default 'auto',
  -- Contre-signature expert + sceau HMAC (voir docs/valuation.md).
  review jsonb,
  created_at timestamptz not null default now()
);

create index if not exists valuation_reports_owner_idx on public.valuation_reports (owner_id, created_at desc);
create index if not exists valuation_reports_status_idx on public.valuation_reports (status);

-- ─── Panier (#29) ───────────────────────────────────────────────────────────

create table if not exists public.carts (
  owner_id uuid primary key references auth.users (id) on delete cascade,
  items jsonb not null default '[]'::jsonb check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) <= 50),
  updated_at timestamptz not null default now()
);

-- ─── Annonces de revente entre membres ──────────────────────────────────────

create table if not exists public.marketplace_listings (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  cellar_bottle_id uuid references public.cellar_bottles (id) on delete set null,
  wine_vintage_id uuid references public.wine_vintages (id) on delete set null,
  title text not null check (char_length(title) between 1 and 200),
  vintage public.millesime not null,
  region public.wine_region not null default 'Autre',
  wine_type public.wine_type not null,
  format public.bottle_format not null default 'bouteille',
  price_eur public.prix_eligible not null,
  quantity integer not null default 1 check (quantity between 1 and 1000),
  description text not null default '' check (char_length(description) <= 5000),
  images text[] not null default '{}' check (cardinality(images) <= 10),
  condition jsonb,
  status public.listing_status not null default 'brouillon',
  sold_price_eur numeric(12, 2) check (sold_price_eur is null or sold_price_eur >= 50),
  sold_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint marketplace_listings_sold check (status <> 'vendue' or (sold_price_eur is not null and sold_at is not null))
);

create index if not exists marketplace_listings_status_idx on public.marketplace_listings (status, created_at desc);
create index if not exists marketplace_listings_seller_idx on public.marketplace_listings (seller_id);

drop trigger if exists marketplace_listings_touch on public.marketplace_listings;
create trigger marketplace_listings_touch before update on public.marketplace_listings
  for each row execute function public.touch_updated_at();

-- Une vente conclue sur la plateforme devient une observation de marché.
create or replace function public.record_platform_sale()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  factor numeric := case new.format
    when 'demi-bouteille' then 0.5 when 'bouteille' then 1 when 'magnum' then 2
    when 'double-magnum' then 4 when 'jeroboam' then 6 when 'rehoboam' then 6
    when 'mathusalem' then 8 when 'imperiale' then 8 else 1 end;
begin
  if new.status = 'vendue' and old.status is distinct from 'vendue'
     and new.wine_vintage_id is not null and new.sold_price_eur / factor >= 50 then
    insert into public.market_observations (
      source_id, wine_vintage_id, kind, raw_name, price, currency, price_eur, price_eur_75cl,
      format, lot_quantity, observed_at, country, venue, external_ref, license, dedup_key
    ) values (
      'prestige-bottles', new.wine_vintage_id, 'vente_plateforme', new.title || ' ' || new.vintage,
      new.sold_price_eur, 'EUR', new.sold_price_eur, round(new.sold_price_eur / factor, 2),
      new.format, new.quantity, new.sold_at, 'FR', 'Prestige Bottles', new.id::text,
      'CGV Prestige Bottles', 'prestige-bottles:' || new.id::text
    ) on conflict (dedup_key) do nothing;
  end if;
  return new;
end $$;

drop trigger if exists marketplace_listings_sale on public.marketplace_listings;
create trigger marketplace_listings_sale after update of status on public.marketplace_listings
  for each row execute function public.record_platform_sale();

-- ─── Suivi et alertes de prix ───────────────────────────────────────────────

create table if not exists public.watchlist (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  wine_vintage_id uuid not null references public.wine_vintages (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, wine_vintage_id)
);

create table if not exists public.price_alerts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  wine_vintage_id uuid not null references public.wine_vintages (id) on delete cascade,
  direction text not null check (direction in ('hausse', 'baisse')),
  threshold_eur numeric(12, 2) not null check (threshold_eur >= 50),
  is_active boolean not null default true,
  last_triggered_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists price_alerts_user_idx on public.price_alerts (user_id);
create index if not exists price_alerts_vintage_idx on public.price_alerts (wine_vintage_id) where is_active;

-- ─── RLS ────────────────────────────────────────────────────────────────────

alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.cellar_bottles enable row level security;
alter table public.bottle_valuation_versions enable row level security;
alter table public.valuation_reports enable row level security;
alter table public.carts enable row level security;
alter table public.marketplace_listings enable row level security;
alter table public.watchlist enable row level security;
alter table public.price_alerts enable row level security;

drop policy if exists "profil personnel" on public.profiles;
create policy "profil personnel" on public.profiles for all to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

drop policy if exists "categories lisibles" on public.categories;
create policy "categories lisibles" on public.categories for select to anon, authenticated using (true);
drop policy if exists "categories admin" on public.categories;
create policy "categories admin" on public.categories for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "produits actifs lisibles" on public.products;
create policy "produits actifs lisibles" on public.products for select to anon, authenticated using (is_active or public.is_admin());
drop policy if exists "produits admin" on public.products;
create policy "produits admin" on public.products for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "cave personnelle" on public.cellar_bottles;
create policy "cave personnelle" on public.cellar_bottles for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

drop policy if exists "historique personnel" on public.bottle_valuation_versions;
create policy "historique personnel" on public.bottle_valuation_versions for select to authenticated
  using (owner_id = (select auth.uid()));

drop policy if exists "rapports personnels" on public.valuation_reports;
create policy "rapports personnels" on public.valuation_reports for select to authenticated
  using (owner_id = (select auth.uid()) or public.is_admin());

drop policy if exists "panier personnel" on public.carts;
create policy "panier personnel" on public.carts for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

drop policy if exists "annonces publiques" on public.marketplace_listings;
create policy "annonces publiques" on public.marketplace_listings for select to anon, authenticated
  using (status in ('active', 'reservee', 'vendue') or seller_id = (select auth.uid()) or public.is_admin());
drop policy if exists "annonces vendeur" on public.marketplace_listings;
create policy "annonces vendeur" on public.marketplace_listings for insert to authenticated
  with check (seller_id = (select auth.uid()));
drop policy if exists "annonces vendeur maj" on public.marketplace_listings;
create policy "annonces vendeur maj" on public.marketplace_listings for update to authenticated
  using (seller_id = (select auth.uid())) with check (seller_id = (select auth.uid()) and status <> 'vendue');
drop policy if exists "annonces vendeur suppr" on public.marketplace_listings;
create policy "annonces vendeur suppr" on public.marketplace_listings for delete to authenticated
  using (seller_id = (select auth.uid()) and status in ('brouillon', 'retiree'));

drop policy if exists "suivi personnel" on public.watchlist;
create policy "suivi personnel" on public.watchlist for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

drop policy if exists "alertes personnelles" on public.price_alerts;
create policy "alertes personnelles" on public.price_alerts for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
