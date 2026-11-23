-- ════════════════════════════════════════════════════════════════════════════
-- Prestige Bottles — base fiscale de chaque observation de prix (#199)
--
-- Une observation dit désormais sous quelle fiscalité son prix est publié :
--   tax_country      pays dont la fiscalité s'applique (lieu de vente, ISO
--                    3166-1 alpha-2) ; null in bond (sous douane) ou inconnu ;
--   price_tax_basis  'ttc' (taxes comprises), 'ht' (hors TVA), 'in_bond'
--                    (entrepôt sous douane, hors droits et TVA), 'inconnu' ;
--   includes_excise  accises comprises : vrai (prix de détail TTC), faux
--                    (in bond), null si inconnu.
-- Les prix 'ht' et 'in_bond' n'entrent dans aucune cote (backend/src/market/cote.ts).
--
-- Reprise des lignes existantes depuis `includes_vat` et la nature, avec la
-- même règle que `taxRegimeOf` (cote.ts) : TVA publiée vraie → 'ttc', fausse
-- → 'in_bond' pour une transaction de bourse, 'ht' sinon ; non publiée →
-- 'ttc' pour un prix de détail (affichage TTC obligatoire), 'inconnu' sinon.
--
-- Idempotent : rejouable sans effet de bord (colonnes et contraintes créées
-- une seule fois, reprise limitée aux lignes encore à 'inconnu').
-- ════════════════════════════════════════════════════════════════════════════

alter table public.market_observations
  add column if not exists tax_country char(2),
  add column if not exists price_tax_basis text not null default 'inconnu',
  add column if not exists includes_excise boolean;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'market_observations_tax_country_check') then
    alter table public.market_observations
      add constraint market_observations_tax_country_check check (tax_country is null or tax_country ~ '^[A-Z]{2}$');
  end if;
  if not exists (select 1 from pg_constraint where conname = 'market_observations_price_tax_basis_check') then
    alter table public.market_observations
      add constraint market_observations_price_tax_basis_check check (price_tax_basis in ('ttc', 'ht', 'in_bond', 'inconnu'));
  end if;
  -- Sous douane : aucune fiscalité nationale, aucune accise acquittée.
  if not exists (select 1 from pg_constraint where conname = 'market_observations_in_bond_check') then
    alter table public.market_observations
      add constraint market_observations_in_bond_check check (
        price_tax_basis <> 'in_bond' or (tax_country is null and includes_excise is not true)
      );
  end if;
end $$;

-- Reprise des observations déjà écrites (seulement celles encore à 'inconnu').
update public.market_observations o
   set price_tax_basis = r.basis,
       tax_country = case when r.basis = 'in_bond' then null else coalesce(o.tax_country, o.country) end,
       includes_excise = case
         when r.basis = 'in_bond' then false
         when r.basis = 'ttc' and o.kind = 'prix_marchand' then true
         else o.includes_excise
       end
  from (
    select id,
           case
             when includes_vat is true then 'ttc'
             when includes_vat is false and kind = 'transaction_bourse' then 'in_bond'
             when includes_vat is false then 'ht'
             when kind = 'prix_marchand' then 'ttc'
             else 'inconnu'
           end as basis
      from public.market_observations
     where price_tax_basis = 'inconnu'
  ) r
 where o.id = r.id
   and r.basis <> 'inconnu';

-- Prix d'enchère dont la base reste inconnue : pays du lieu de vente, comme à l'ingestion.
update public.market_observations
   set tax_country = country
 where price_tax_basis = 'inconnu' and tax_country is null and country is not null;

comment on column public.market_observations.tax_country is
  'Pays dont la fiscalité s''applique au prix (ISO 3166-1 alpha-2) ; null in bond ou inconnu (#199).';
comment on column public.market_observations.price_tax_basis is
  'Base fiscale du prix : ttc, ht, in_bond (hors droits et TVA) ou inconnu ; ht et in_bond n''entrent dans aucune cote (#199).';
comment on column public.market_observations.includes_excise is
  'Accises comprises dans le prix : vrai (détail TTC), faux (in bond), null si inconnu (#199).';
