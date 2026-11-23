-- ════════════════════════════════════════════════════════════════════════════
-- Prestige Bottles — détail des comparables de l'historique des cotes réservé
-- au serveur (revue de #225)
--
-- `wine_valuations.comparables` recopie, pour chaque vente retenue, sa source,
-- son prix, sa date, sa maison et sa référence externe. La RLS cache aux
-- visiteurs les observations exclues (`market_observations`, politique
-- « observations lisibles »), pas ces copies : la table était lisible en
-- entier par `anon` et `authenticated` (politique « valorisations lisibles »).
--
-- La lecture de la table reste publique, colonne par colonne, sauf
-- `comparables`. Le serveur lit et écrit avec la clé secrète (`service_role`,
-- non concerné) ; il ne sélectionne jamais `comparables` pour l'affichage
-- (market-query.service.ts). Les lignes qui citent une vente retirée d'un jeu
-- de données sont en plus supprimées à la synchronisation
-- (backend/src/market-data/dataset-withdrawal.ts).
--
-- Une colonne ajoutée plus tard n'est pas lisible sans compte tant qu'elle
-- n'est pas ajoutée à la liste ci-dessous (dictionnaire-donnees.spec.ts).
--
-- Idempotente : revoke et grant sont rejouables sans effet de bord.
-- ════════════════════════════════════════════════════════════════════════════

revoke select on public.wine_valuations from anon, authenticated;

grant select (
  id,
  wine_vintage_id,
  as_of,
  basis,
  estimate_low,
  estimate_mid,
  estimate_high,
  comparables_count,
  sources,
  evidence_hash,
  method_version
) on public.wine_valuations to anon, authenticated;

comment on column public.wine_valuations.comparables is 'Détail des comparables : source, nature, prix, date, format, pondération, référence (50 au plus). Lisible par le serveur seul (ni anon ni authenticated) ; les lignes citant une vente retirée du jeu de sa source sont supprimées.';
