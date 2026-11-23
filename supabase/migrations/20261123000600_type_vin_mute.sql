-- ════════════════════════════════════════════════════════════════════════════
-- Prestige Bottles — type de vin `vin_mute` (vins mutés / fortifiés) (#198)
--
-- Jerez (fino, manzanilla, amontillado, oloroso), porto, madère : des vins
-- mutés à l'alcool, pas des spiritueux. Jusqu'ici ils tombaient en
-- `vin_liquoreux`, ce qui mêlait un fino sec et un sauternes.
--
-- Les codes sont définis dans backend/src/shared/eligibility.ts (`WINE_TYPES`)
-- et backend/src/market-data/contract.ts (`WineTypeCode`) ; les listes doivent
-- rester identiques (contrôlé par eligibility.spec.ts).
--
-- Retour arrière : PostgreSQL ne sait pas retirer une valeur d'enum ; une
-- valeur inutilisée est sans effet.
--
-- Idempotent : rejouable sans effet de bord.
-- ════════════════════════════════════════════════════════════════════════════

alter type public.wine_type add value if not exists 'vin_mute';
