-- ════════════════════════════════════════════════════════════════════════════
-- Prestige Bottles — 2/4 : données de marché (cotes, enchères, offres)
--
-- Chaque prix ingéré est une observation traçable : source, nature (enchère,
-- transaction de bourse, offre marchand, annonce, vente conclue), devise,
-- taux de change, frais, format, date et référence externe. Les synthèses par
-- millésime (`wine_market_summary`) sont recalculées par le moteur TypeScript
-- (backend/src/market) après chaque synchronisation.
-- ════════════════════════════════════════════════════════════════════════════

do $$ begin
  create type public.source_kind as enum (
    'maison_encheres', 'bourse', 'agregateur_prix', 'marketplace', 'referentiel', 'notes_critiques', 'change', 'interne'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.source_access as enum ('cle_api', 'oauth', 'licence', 'public', 'import');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.observation_kind as enum (
    'enchere_marteau',      -- prix d'adjudication hors frais
    'enchere_frais_inclus', -- prix d'adjudication frais acheteur inclus
    'transaction_bourse',   -- transaction conclue (Liv-ex…)
    'offre_bourse',         -- meilleure offre de vente sur une bourse
    'demande_bourse',       -- meilleure demande d'achat sur une bourse
    'prix_marchand',        -- prix affiché par un marchand (pas une vente conclue)
    'annonce_marketplace',  -- annonce active sur une autre plateforme
    'vente_marketplace',    -- vente conclue sur une autre plateforme
    'vente_plateforme'      -- vente conclue sur Prestige Bottles
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.sync_status as enum ('en_cours', 'succes', 'partiel', 'echec', 'ignore');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.valuation_basis as enum ('ventes-comparables', 'donnees-insuffisantes');
exception when duplicate_object then null; end $$;

-- ─── Sources de données ─────────────────────────────────────────────────────

create table if not exists public.market_sources (
  id text primary key check (id ~ '^[a-z0-9-]{2,60}$'),
  name text not null,
  kind public.source_kind not null,
  access public.source_access not null,
  homepage text check (homepage ~ '^https://'),
  -- Variables d'environnement requises (noms seulement, jamais les valeurs).
  required_env text[] not null default '{}',
  -- Natures d'observation produites par ce connecteur.
  produces public.observation_kind[] not null default '{}',
  license_note text not null default '',
  -- Activée par l'administrateur ET configurée côté serveur pour synchroniser.
  enabled boolean not null default true,
  sync_interval_minutes integer not null default 1440 check (sync_interval_minutes between 5 and 43200),
  last_sync_at timestamptz,
  last_status public.sync_status,
  last_error text,
  observations_count bigint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists market_sources_touch on public.market_sources;
create trigger market_sources_touch before update on public.market_sources
  for each row execute function public.touch_updated_at();

-- ─── Journal des synchronisations ───────────────────────────────────────────

create table if not exists public.sync_runs (
  id uuid primary key default gen_random_uuid(),
  source_id text not null references public.market_sources (id) on delete cascade,
  status public.sync_status not null default 'en_cours',
  triggered_by text not null default 'cron' check (triggered_by in ('cron', 'admin', 'import', 'webhook')),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  items_fetched integer not null default 0,
  items_inserted integer not null default 0,
  items_updated integer not null default 0,
  items_rejected integer not null default 0,
  -- { "prix_inferieur_seuil": 12, "spiritueux": 3, "vin_non_apparie": 5 }
  rejection_reasons jsonb not null default '{}'::jsonb,
  error text
);

create index if not exists sync_runs_source_idx on public.sync_runs (source_id, started_at desc);

-- ─── Taux de change BCE (1 EUR = rate unités de la devise) ──────────────────

create table if not exists public.fx_rates (
  currency char(3) not null check (currency ~ '^[A-Z]{3}$'),
  rate_date date not null,
  rate_per_eur numeric(18, 8) not null check (rate_per_eur > 0),
  source text not null default 'BCE via Frankfurter',
  primary key (currency, rate_date)
);

-- Conversion au dernier taux connu à la date demandée (EUR → identité).
create or replace function public.to_eur(amount numeric, currency text, at_date date default current_date)
returns numeric
language sql
stable
set search_path = ''
as $$
  select case
    when upper(currency) = 'EUR' then amount
    else amount / (
      select f.rate_per_eur from public.fx_rates f
      where f.currency = upper(to_eur.currency) and f.rate_date <= at_date
      order by f.rate_date desc limit 1
    )
  end
$$;

-- ─── Observations de prix ───────────────────────────────────────────────────

create table if not exists public.market_observations (
  id uuid primary key default gen_random_uuid(),
  source_id text not null references public.market_sources (id) on delete restrict,
  sync_run_id uuid references public.sync_runs (id) on delete set null,
  wine_vintage_id uuid not null references public.wine_vintages (id) on delete cascade,
  kind public.observation_kind not null,
  -- Libellé tel que publié par la source (audit de l'appariement).
  raw_name text not null,
  match_confidence numeric(4, 3) not null default 1 check (match_confidence between 0 and 1),
  -- Prix d'UNE bouteille du format indiqué, dans la devise de la source.
  price numeric(14, 2) not null check (price > 0),
  currency char(3) not null default 'EUR' check (currency ~ '^[A-Z]{3}$'),
  fx_rate_per_eur numeric(18, 8) not null default 1 check (fx_rate_per_eur > 0),
  price_eur numeric(14, 2) not null check (price_eur > 0),
  -- Équivalent bouteille 75 cl : c'est lui qui porte le seuil de 50 €.
  price_eur_75cl public.prix_eligible not null,
  includes_buyer_premium boolean,
  buyer_premium_pct numeric(5, 2) check (buyer_premium_pct between 0 and 60),
  includes_vat boolean,
  format public.bottle_format not null default 'bouteille',
  volume_ml integer not null default 750 check (volume_ml between 187 and 30000),
  lot_quantity integer not null default 1 check (lot_quantity between 1 and 10000),
  observed_at timestamptz not null,
  country char(2) check (country ~ '^[A-Z]{2}$'),
  -- Maison de ventes, marchand ou plateforme ayant publié le prix.
  venue text,
  sale_name text,
  lot_number text,
  external_ref text,
  url text check (url ~ '^https://'),
  condition jsonb,
  provenance text,
  -- Référence du droit d'usage (contrat, licence, CGU de l'API).
  license text not null default '',
  raw jsonb not null default '{}'::jsonb,
  -- Empêche d'ingérer deux fois la même vente (source + référence ou empreinte).
  dedup_key text not null unique,
  -- Exclusion manuelle (doublon inter-sources, lot mixte, prix aberrant justifié).
  excluded boolean not null default false,
  exclusion_reason text,
  ingested_at timestamptz not null default now(),
  constraint market_observations_exclusion check (not excluded or exclusion_reason is not null),
  constraint market_observations_premium check (buyer_premium_pct is null or kind in ('enchere_marteau', 'enchere_frais_inclus'))
);

create index if not exists market_observations_vintage_idx on public.market_observations (wine_vintage_id, observed_at desc);
create index if not exists market_observations_kind_idx on public.market_observations (kind, observed_at desc);
create index if not exists market_observations_source_idx on public.market_observations (source_id, observed_at desc);

-- ─── Synthèse de marché par millésime (lue par le site, temps réel) ─────────

create table if not exists public.wine_market_summary (
  wine_vintage_id uuid primary key references public.wine_vintages (id) on delete cascade,
  basis public.valuation_basis not null default 'donnees-insuffisantes',
  -- Fourchette issue des ventes conclues (P25 / médiane pondérée / P75), en € pour 75 cl.
  estimate_low numeric(12, 2),
  estimate_mid numeric(12, 2),
  estimate_high numeric(12, 2),
  comparables_count integer not null default 0,
  sources_count integer not null default 0,
  dispersion_ratio numeric(8, 4),
  median_age_days integer,
  insufficient_reason text,
  last_sale_eur numeric(12, 2),
  last_sale_at timestamptz,
  last_sale_venue text,
  auction_results_12m integer not null default 0,
  -- Prix affichés par les marchands : contexte, jamais une vente conclue.
  retail_min_eur numeric(12, 2),
  retail_avg_eur numeric(12, 2),
  retail_max_eur numeric(12, 2),
  retail_offers_count integer not null default 0,
  -- Annonces actives sur d'autres plateformes.
  listings_count integer not null default 0,
  listings_min_eur numeric(12, 2),
  exchange_bid_eur numeric(12, 2),
  exchange_offer_eur numeric(12, 2),
  trend_12m_pct numeric(8, 2),
  -- Score 0-100 dérivé du volume et de la fréquence des ventes observées.
  liquidity_score smallint check (liquidity_score between 0 and 100),
  -- Bouteille visible sur le site : valeur de référence ≥ 50 €.
  is_eligible boolean generated always as (
    coalesce(estimate_mid, retail_avg_eur, listings_min_eur, last_sale_eur, 0) >= 50
  ) stored,
  method_version text not null default 'v1',
  computed_at timestamptz not null default now()
);

create index if not exists wine_market_summary_eligible_idx on public.wine_market_summary (is_eligible, estimate_mid desc);

-- Historique des estimations (graphiques d'évolution, audit).
create table if not exists public.wine_valuations (
  id uuid primary key default gen_random_uuid(),
  wine_vintage_id uuid not null references public.wine_vintages (id) on delete cascade,
  as_of timestamptz not null default now(),
  basis public.valuation_basis not null,
  estimate_low numeric(12, 2),
  estimate_mid numeric(12, 2),
  estimate_high numeric(12, 2),
  comparables_count integer not null default 0,
  sources text[] not null default '{}',
  -- Détail des comparables (source, prix, date, pondération, référence).
  comparables jsonb not null default '[]'::jsonb,
  evidence_hash text not null,
  method_version text not null default 'v1',
  unique (wine_vintage_id, evidence_hash)
);

create index if not exists wine_valuations_vintage_idx on public.wine_valuations (wine_vintage_id, as_of desc);

-- ─── Indices de marché (courbes de la page Marché) ──────────────────────────

create table if not exists public.market_index_points (
  index_code text not null check (index_code ~ '^PB-[A-Z]+$'),
  point_date date not null,
  -- Base 100 au premier point de l'indice.
  value numeric(12, 4) not null,
  -- Moyenne brute des estimations médianes des constituants (€).
  raw_level numeric(12, 2) not null,
  constituents integer not null check (constituents >= 0),
  computed_at timestamptz not null default now(),
  primary key (index_code, point_date)
);

-- Recalcule les indices du jour à partir des synthèses éligibles.
-- PB-ALL (tout le périmètre), PB-CHAMPAGNE, PB-BORDEAUX, PB-BOURGOGNE, PB-RHONE…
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

-- ─── Vues de lecture (respectent la RLS de l'appelant) ──────────────────────

create or replace view public.market_wines
with (security_invoker = true) as
select
  v.id as wine_vintage_id,
  w.id as wine_id,
  w.slug as wine_slug,
  w.name as wine_name,
  v.vintage,
  w.wine_type,
  w.region,
  w.country,
  w.classification,
  w.lwin7,
  v.lwin11,
  p.name as producer_name,
  a.name as appellation_name,
  v.drink_from,
  v.drink_to,
  v.critic_score,
  s.basis,
  s.estimate_low,
  s.estimate_mid,
  s.estimate_high,
  s.comparables_count,
  s.sources_count,
  s.last_sale_eur,
  s.last_sale_at,
  s.last_sale_venue,
  s.auction_results_12m,
  s.retail_min_eur,
  s.retail_avg_eur,
  s.retail_max_eur,
  s.listings_count,
  s.listings_min_eur,
  s.trend_12m_pct,
  s.liquidity_score,
  coalesce(s.is_eligible, false) as is_eligible,
  s.computed_at
from public.wine_vintages v
join public.wines w on w.id = v.wine_id
join public.producers p on p.id = w.producer_id
left join public.appellations a on a.id = w.appellation_id
left join public.wine_market_summary s on s.wine_vintage_id = v.id;

create or replace view public.auction_results
with (security_invoker = true) as
select
  o.id,
  o.observed_at,
  o.source_id,
  o.venue,
  o.sale_name,
  o.lot_number,
  o.kind,
  o.price,
  o.currency,
  o.price_eur,
  o.price_eur_75cl,
  o.includes_buyer_premium,
  o.buyer_premium_pct,
  o.format,
  o.lot_quantity,
  o.url,
  o.wine_vintage_id,
  w.name as wine_name,
  v.vintage,
  w.region,
  w.wine_type
from public.market_observations o
join public.wine_vintages v on v.id = o.wine_vintage_id
join public.wines w on w.id = v.wine_id
where o.kind in ('enchere_marteau', 'enchere_frais_inclus') and not o.excluded;

-- ─── RLS ────────────────────────────────────────────────────────────────────

alter table public.market_sources enable row level security;
alter table public.sync_runs enable row level security;
alter table public.fx_rates enable row level security;
alter table public.market_observations enable row level security;
alter table public.wine_market_summary enable row level security;
alter table public.wine_valuations enable row level security;
alter table public.market_index_points enable row level security;

drop policy if exists "sources lisibles" on public.market_sources;
create policy "sources lisibles" on public.market_sources for select to anon, authenticated using (true);
drop policy if exists "sources admin" on public.market_sources;
create policy "sources admin" on public.market_sources for update to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "sync admin" on public.sync_runs;
create policy "sync admin" on public.sync_runs for select to authenticated using (public.is_admin());

drop policy if exists "fx lisibles" on public.fx_rates;
create policy "fx lisibles" on public.fx_rates for select to anon, authenticated using (true);

drop policy if exists "observations lisibles" on public.market_observations;
create policy "observations lisibles" on public.market_observations for select to anon, authenticated using (not excluded or public.is_admin());
drop policy if exists "observations admin" on public.market_observations;
create policy "observations admin" on public.market_observations for update to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "synthese lisible" on public.wine_market_summary;
create policy "synthese lisible" on public.wine_market_summary for select to anon, authenticated using (true);
drop policy if exists "valorisations lisibles" on public.wine_valuations;
create policy "valorisations lisibles" on public.wine_valuations for select to anon, authenticated using (true);
drop policy if exists "indices lisibles" on public.market_index_points;
create policy "indices lisibles" on public.market_index_points for select to anon, authenticated using (true);

-- ─── Sources connues (structure seulement : aucune donnée de prix) ──────────
-- Une source sans identifiants configurés côté serveur reste « non configurée »
-- et n'est jamais appelée. Aucun scraping : uniquement API officielles,
-- flux sous licence ou imports au format modèle (docs/market-data.md).

insert into public.market_sources (id, name, kind, access, homepage, required_env, produces, license_note, sync_interval_minutes) values
  ('frankfurter-bce', 'Taux de change BCE (Frankfurter)', 'change', 'public', 'https://frankfurter.dev', '{}', '{}',
   'Taux de référence de la Banque centrale européenne, API publique sans clé.', 720),
  ('wikidata', 'Wikidata (producteurs & maisons)', 'referentiel', 'public', 'https://www.wikidata.org', '{}', '{}',
   'Données CC0. Sert uniquement au référentiel producteurs, jamais aux prix.', 10080),
  ('lwin', 'LWIN — Liv-ex Wine Identification Number', 'referentiel', 'import', 'https://www.liv-ex.com/lwin/', '{LWIN_CSV_URL}', '{}',
   'Base LWIN sous licence Creative Commons ; import du fichier CSV officiel.', 10080),
  ('open-food-facts', 'Open Food Facts (codes-barres)', 'referentiel', 'public', 'https://world.openfoodfacts.org', '{}', '{}',
   'Base ODbL ; identification par code-barres lors du scan, pas de prix.', 10080),
  ('global-wine-score', 'GlobalWineScore', 'notes_critiques', 'cle_api', 'https://www.globalwinescore.com', '{GLOBAL_WINE_SCORE_TOKEN}', '{}',
   'Agrégat de notes critiques ; jeton API et plan d''usage requis.', 10080),
  ('wine-searcher', 'Wine-Searcher', 'agregateur_prix', 'cle_api', 'https://www.wine-searcher.com/trade/ws-api', '{WINE_SEARCHER_API_KEY}', '{prix_marchand}',
   'Prix marchands (moyenne/min/max) : contexte de marché, pas des ventes conclues. Clé API commerciale.', 1440),
  ('liv-ex', 'Liv-ex', 'bourse', 'cle_api', 'https://www.liv-ex.com', '{LIVEX_CLIENT_KEY,LIVEX_CLIENT_SECRET}', '{transaction_bourse,offre_bourse,demande_bourse}',
   'Données professionnelles sous licence (Price Data API). Adhésion et contrat requis.', 1440),
  ('ebay', 'eBay (annonces & ventes)', 'marketplace', 'oauth', 'https://developer.ebay.com', '{EBAY_CLIENT_ID,EBAY_CLIENT_SECRET}', '{annonce_marketplace,vente_marketplace}',
   'Browse API (annonces actives) ; Marketplace Insights (ventes conclues) sur accès accordé par eBay.', 360),
  ('idealwine', 'iDealwine', 'maison_encheres', 'licence', 'https://www.idealwine.com', '{IDEALWINE_FEED_URL,IDEALWINE_FEED_TOKEN}', '{enchere_frais_inclus,enchere_marteau}',
   'Aucune API publique ; flux uniquement sur accord écrit (CGU : réutilisation interdite sans autorisation).', 1440),
  ('sothebys', 'Sotheby''s Wine', 'maison_encheres', 'licence', 'https://www.sothebys.com/en/departments/wine', '{SOTHEBYS_FEED_URL,SOTHEBYS_FEED_TOKEN}', '{enchere_frais_inclus,enchere_marteau}',
   'Résultats d''enchères sur flux licencié ou import au format modèle.', 1440),
  ('christies', 'Christie''s Wine & Spirits', 'maison_encheres', 'licence', 'https://www.christies.com/en/departments/wine-and-spirits', '{CHRISTIES_FEED_URL,CHRISTIES_FEED_TOKEN}', '{enchere_frais_inclus,enchere_marteau}',
   'Résultats d''enchères sur flux licencié ou import au format modèle.', 1440),
  ('acker', 'Acker Wines', 'maison_encheres', 'licence', 'https://www.ackerwines.com', '{ACKER_FEED_URL,ACKER_FEED_TOKEN}', '{enchere_frais_inclus,enchere_marteau}',
   'Résultats d''enchères sur flux licencié ou import au format modèle.', 1440),
  ('zachys', 'Zachys', 'maison_encheres', 'licence', 'https://www.zachys.com', '{ZACHYS_FEED_URL,ZACHYS_FEED_TOKEN}', '{enchere_frais_inclus,enchere_marteau}',
   'Résultats d''enchères sur flux licencié ou import au format modèle.', 1440),
  ('hart-davis-hart', 'Hart Davis Hart', 'maison_encheres', 'licence', 'https://www.hdhwine.com', '{HDH_FEED_URL,HDH_FEED_TOKEN}', '{enchere_frais_inclus,enchere_marteau}',
   'Résultats d''enchères sur flux licencié ou import au format modèle.', 1440),
  ('bonhams', 'Bonhams', 'maison_encheres', 'licence', 'https://www.bonhams.com', '{BONHAMS_FEED_URL,BONHAMS_FEED_TOKEN}', '{enchere_frais_inclus,enchere_marteau}',
   'Résultats d''enchères sur flux licencié ou import au format modèle.', 1440),
  ('baghera', 'Baghera/wines', 'maison_encheres', 'licence', 'https://www.bagherawines.com', '{BAGHERA_FEED_URL,BAGHERA_FEED_TOKEN}', '{enchere_frais_inclus,enchere_marteau}',
   'Résultats d''enchères sur flux licencié ou import au format modèle.', 1440),
  ('drouot', 'Drouot / Interenchères (ventes de vins)', 'maison_encheres', 'licence', 'https://www.drouot.com', '{DROUOT_FEED_URL,DROUOT_FEED_TOKEN}', '{enchere_frais_inclus,enchere_marteau}',
   'Résultats des études de commissaires-priseurs sur flux licencié ou import au format modèle.', 1440),
  ('winebid', 'WineBid', 'maison_encheres', 'licence', 'https://www.winebid.com', '{WINEBID_FEED_URL,WINEBID_FEED_TOKEN}', '{enchere_frais_inclus,enchere_marteau}',
   'Résultats d''enchères en ligne sur flux licencié ou import au format modèle.', 1440),
  ('import-manuel', 'Import CSV / JSON (format modèle)', 'interne', 'import', null, '{}', '{enchere_marteau,enchere_frais_inclus,transaction_bourse,prix_marchand,annonce_marketplace,vente_marketplace}',
   'Import administrateur de données dont les droits d''usage sont établis (gabarit docs/templates).', 43200),
  ('prestige-bottles', 'Ventes Prestige Bottles', 'interne', 'public', null, '{}', '{vente_plateforme}',
   'Ventes conclues sur la plateforme ; droits définis par les CGV.', 60)
on conflict (id) do update set
  name = excluded.name, kind = excluded.kind, access = excluded.access, homepage = excluded.homepage,
  required_env = excluded.required_env, produces = excluded.produces, license_note = excluded.license_note;
