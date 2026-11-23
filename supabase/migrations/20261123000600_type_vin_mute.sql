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
-- Dictionnaire des données (20261123000200_dictionnaire_colonnes.sql, le
-- dernier commentaire l'emporte) : `wines.wine_type` liste `vin_mute`, et
-- `market_observations.buyer_premium_pct` est décrit comme le taux TTC stocké
-- (un taux publié HT est ramené TTC à l'import, `buyerPremiumPctInclVat`).
-- Ces `comment on column` n'utilisent pas la nouvelle valeur d'enum : ils
-- peuvent suivre `alter type … add value` dans la même transaction.
-- docs/dictionnaire-donnees.md est régénéré par
-- `node scripts/generer-dictionnaire.mjs`.
--
-- Retour arrière : PostgreSQL ne sait pas retirer une valeur d'enum ; une
-- valeur inutilisée est sans effet. Les commentaires précédents sont dans
-- 20261123000200_dictionnaire_colonnes.sql.
--
-- Idempotent : rejouable sans effet de bord.
-- ════════════════════════════════════════════════════════════════════════════

alter type public.wine_type add value if not exists 'vin_mute';

comment on column public.wines.wine_type is 'Type de vin : vin_rouge, vin_blanc, vin_rose, vin_liquoreux, vin_effervescent, champagne, vin_mute (vin muté : jerez, porto, madère).';
comment on column public.market_observations.buyer_premium_pct is 'Enchères : taux de commission acheteur TTC (0 à 60 %), ajouté à un prix marteau pour la cote ; un taux publié HT est majoré à l''import de la TVA sur la commission (20 % HT + IVA 21 % → 24,2 %).';
