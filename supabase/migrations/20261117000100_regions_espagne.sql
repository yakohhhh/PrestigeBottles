-- ════════════════════════════════════════════════════════════════════════════
-- Prestige Bottles — régions espagnoles dans l'enum wine_region (#197)
--
-- Décision : docs/taxonomie-regions.md (enum étendu plutôt qu'une table).
-- Les codes et leurs libellés sont définis dans backend/src/shared/regions.ts ;
-- les deux listes doivent rester identiques, dans le même ordre.
--
-- Ce fichier n'ajoute que les valeurs : une valeur ajoutée par `add value` ne
-- peut pas servir dans la transaction qui l'ajoute. Le reclassement des vins
-- espagnols aujourd'hui en « Autre » fait l'objet d'une migration suivante.
--
-- `before 'Autre'` garde « Autre » en dernier dans les tris par région.
-- Retour arrière : PostgreSQL ne sait pas retirer une valeur d'enum ; les
-- valeurs inutilisées sont sans effet (voir la note de décision).
--
-- Idempotent : rejouable sans effet de bord.
-- ════════════════════════════════════════════════════════════════════════════

alter type public.wine_region add value if not exists 'Rioja' before 'Autre';
alter type public.wine_region add value if not exists 'RiberaDelDuero' before 'Autre';
alter type public.wine_region add value if not exists 'Priorat' before 'Autre';
alter type public.wine_region add value if not exists 'Toro' before 'Autre';
alter type public.wine_region add value if not exists 'CastillaYLeon' before 'Autre';
alter type public.wine_region add value if not exists 'Jerez' before 'Autre';
alter type public.wine_region add value if not exists 'Penedes' before 'Autre';
alter type public.wine_region add value if not exists 'Cava' before 'Autre';
alter type public.wine_region add value if not exists 'Bierzo' before 'Autre';
alter type public.wine_region add value if not exists 'EspagneAutre' before 'Autre';
