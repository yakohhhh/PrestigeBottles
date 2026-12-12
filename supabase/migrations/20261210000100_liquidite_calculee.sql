-- Liquidité et tendance calculées (#258) : une seule définition
-- (`backend/src/market/liquidity.ts`), sur les ventes retenues par la cote
-- (36 mois), partagée par la cave et la synthèse publique. Seule la
-- description de la colonne change ; la valeur est recalculée par le moteur
-- TypeScript, progressivement (voir docs/deployment.md). Idempotente.

comment on column public.wine_market_summary.liquidity_score is 'Liquidité 0-100 sur les ventes conclues des 36 derniers mois : ventes distinctes (50), maisons (20), délai moyen entre deux ventes (30) ; null sous 3 ventes distinctes (inconnue, comme la cote).';
