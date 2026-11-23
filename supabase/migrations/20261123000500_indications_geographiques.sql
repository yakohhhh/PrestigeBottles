-- ════════════════════════════════════════════════════════════════════════════
-- Prestige Bottles — indications géographiques de vins enregistrées dans l'UE
-- et référentiel espagnol aligné sur le registre du MAPA (#196)
--
-- 1. Table `geographical_indications` : AOP / IGP du registre eAmbrosia de la
--    Commission, avec le terme traditionnel national (MAPA pour l'Espagne :
--    DOCa, DO, VP, VC, VT). Chaque source est datée : eAmbrosia (lien et date
--    de relevé) et la liste nationale dont viennent le terme et la communauté
--    (lien et date de mise à jour), à citer toutes deux. Faits publics
--    seulement : aucune coordonnée des groupements de producteurs. Lignes :
--    supabase/seed/referentiel.sql, généré depuis
--    backend/src/market-data/ig-espagne.data.ts.
-- 2. Bases déjà semées (le seed ne fait que des insertions) : Priorat passe de
--    « DOQ » (nom catalan) à « DOCa », les vins espagnols reçoivent leur
--    mention de vieillissement (`metadata.agingMention`) et les 4 vins sans
--    alias leurs libellés usuels, comme dans referentiel.data.ts.
-- 3. Dictionnaire des données : le commentaire de `wines.metadata`
--    (20261123000200) cite aussi la clé `agingMention`.
--
-- Documentation : docs/referentiel-espagne.md.
-- Idempotent : rejouable sans effet de bord.
-- ════════════════════════════════════════════════════════════════════════════

create table if not exists public.geographical_indications (
  id uuid primary key default gen_random_uuid(),
  country text not null check (country ~ '^[A-Z]{2}$'),
  -- Nom protégé enregistré (variantes linguistiques séparées par « / »).
  name text not null check (char_length(name) between 1 and 300),
  gi_type text not null check (gi_type in ('PDO', 'PGI')),
  -- Terme traditionnel national (Espagne : DOCa, DO, VP, VC, VT).
  traditional_term text,
  -- Numéro de dossier UE (PDO-ES-…, PGI-ES-…) et identifiant eAmbrosia (EUGI…).
  file_number text not null unique,
  eambrosia_id text unique,
  -- Communauté autonome (Espagne) ou région administrative.
  community text,
  -- Registre eAmbrosia : lien et date de relevé.
  source_url text not null,
  retrieved_at date not null,
  -- Liste nationale dont viennent traditional_term et community (Espagne :
  -- PDF du MAPA) : lien et date de mise à jour publiée, à citer avec eux.
  national_list_url text,
  national_list_updated_at date,
  created_at timestamptz not null default now(),
  constraint geographical_indications_national_list_check check (
    (national_list_url is null) = (national_list_updated_at is null)
    and (national_list_url is not null or (traditional_term is null and community is null))
  )
);

create index if not exists geographical_indications_country_idx on public.geographical_indications (country);

-- RLS : lecture publique, écriture réservée au service (clé secrète).
alter table public.geographical_indications enable row level security;
drop policy if exists "geographical_indications lisibles" on public.geographical_indications;
create policy "geographical_indications lisibles" on public.geographical_indications for select to anon, authenticated using (true);

-- ─── Référentiel espagnol déjà semé ─────────────────────────────────────────

update public.appellations
set designation = 'DOCa'
where slug = public.slugify('Priorat') and designation = 'DOQ';

update public.wines w
set metadata = coalesce(w.metadata, '{}'::jsonb) || jsonb_build_object('agingMention', 'gran_reserva')
from (values
  ('Pesquera Janus Gran Reserva'),
  ('Marqués de Murrieta Castillo Ygay Gran Reserva Especial'),
  ('La Rioja Alta Gran Reserva 890'),
  ('La Rioja Alta Gran Reserva 904'),
  ('López de Heredia Viña Tondonia Gran Reserva'),
  ('Muga Prado Enea Gran Reserva'),
  ('Remírez de Ganuza Gran Reserva'),
  ('CVNE Imperial Gran Reserva')
) as v(name)
where w.slug = public.slugify(v.name) and w.country = 'ES' and not (coalesce(w.metadata, '{}'::jsonb) ? 'agingMention');

update public.wines w
set metadata = coalesce(w.metadata, '{}'::jsonb) || jsonb_build_object('aliases', v.aliases)
from (values
  ('Flor de Pingus', array['Pingus Flor de Pingus', 'Flor de Pingus Ribera del Duero']),
  ('Teso La Monja', array['Bodega Teso La Monja', 'Teso La Monja Toro']),
  ('Clos Erasmus', array['Clos i Terrasses Erasmus', 'Clos Erasmus Priorat']),
  ('Clos Mogador', array['Clos Mogador Priorat', 'Clos Mogador Priorato'])
) as v(name, aliases)
where w.slug = public.slugify(v.name) and w.country = 'ES'
  and coalesce(jsonb_array_length(w.metadata -> 'aliases'), 0) = 0;

-- ─── Dictionnaire des données (docs/dictionnaire-donnees.md) ────────────────

comment on column public.wines.metadata is 'Métadonnées JSON : aliases (libellés usuels des catalogues, appariement exact), agingMention (mention de vieillissement espagnole : joven, roble, crianza, reserva, gran_reserva ; absente si l''étiquette n''en porte pas), nv_allowed (cuvée vendue sans millésime), source.';
