-- Critère d'acceptation #197 : aucun vin, producteur ni appellation espagnol
-- en « Autre ». Attendu : 0 ligne.
--
-- Application : psql "$DATABASE_URL" -f supabase/checks/197_vins_espagnols_hors_autre.sql

select 'wines' as table_name, slug from public.wines where country = 'ES' and region = 'Autre'
union all
select 'producers', slug from public.producers where country = 'ES' and region = 'Autre'
union all
select 'appellations', slug from public.appellations where country = 'ES' and region = 'Autre'
order by 1, 2;
