-- ════════════════════════════════════════════════════════════════════════════
-- Retour arrière de 20261117000200_reclassement_vins_espagnols.sql (#197)
--
-- Remet en « Autre » toute ligne classée dans une région espagnole, y compris
-- celles écrites après la migration : l'application d'avant #197 ne connaît
-- que les 8 régions françaises et « Autre ». À jouer avec le retour du code.
--
-- Les valeurs restent dans l'enum `wine_region` (PostgreSQL ne sait pas les
-- retirer) : inutilisées, elles sont sans effet (docs/taxonomie-regions.md).
--
-- Application : psql "$DATABASE_URL" -f supabase/rollback/20261117000200_reclassement_vins_espagnols.down.sql
-- ════════════════════════════════════════════════════════════════════════════

begin;

update public.appellations set region = 'Autre'
where region in ('Rioja', 'RiberaDelDuero', 'Priorat', 'Toro', 'CastillaYLeon', 'Jerez', 'Penedes', 'Cava', 'Bierzo', 'EspagneAutre');

update public.producers set region = 'Autre'
where region in ('Rioja', 'RiberaDelDuero', 'Priorat', 'Toro', 'CastillaYLeon', 'Jerez', 'Penedes', 'Cava', 'Bierzo', 'EspagneAutre');

update public.wines set region = 'Autre'
where region in ('Rioja', 'RiberaDelDuero', 'Priorat', 'Toro', 'CastillaYLeon', 'Jerez', 'Penedes', 'Cava', 'Bierzo', 'EspagneAutre');

update public.cellar_bottles set region = 'Autre'
where region in ('Rioja', 'RiberaDelDuero', 'Priorat', 'Toro', 'CastillaYLeon', 'Jerez', 'Penedes', 'Cava', 'Bierzo', 'EspagneAutre');

update public.marketplace_listings set region = 'Autre'
where region in ('Rioja', 'RiberaDelDuero', 'Priorat', 'Toro', 'CastillaYLeon', 'Jerez', 'Penedes', 'Cava', 'Bierzo', 'EspagneAutre');

update public.products set region = 'Autre'
where region in ('Rioja', 'RiberaDelDuero', 'Priorat', 'Toro', 'CastillaYLeon', 'Jerez', 'Penedes', 'Cava', 'Bierzo', 'EspagneAutre');

commit;
