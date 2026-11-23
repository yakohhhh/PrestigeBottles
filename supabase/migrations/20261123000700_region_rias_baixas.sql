-- ════════════════════════════════════════════════════════════════════════════
-- Prestige Bottles — région Rías Baixas dans l'enum wine_region
--
-- Extension du référentiel espagnol : les albariños de la DO Rías Baixas
-- (Pazo de Señorans, Do Ferreiro, Martín Códax…) sortent de « EspagneAutre ».
-- Code et libellés définis dans backend/src/shared/regions.ts ; les deux
-- listes doivent rester identiques, dans le même ordre (test
-- backend/src/shared/regions.spec.ts). Décision : docs/taxonomie-regions.md.
--
-- `before 'EspagneAutre'` garde « Autres régions d'Espagne » après les régions
-- nommées, et « Autre » en dernier. Retour arrière : PostgreSQL ne sait pas
-- retirer une valeur d'enum ; une valeur inutilisée est sans effet.
--
-- Idempotent : rejouable sans effet de bord.
-- ════════════════════════════════════════════════════════════════════════════

alter type public.wine_region add value if not exists 'RiasBaixas' before 'EspagneAutre';
