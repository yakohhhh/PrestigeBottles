-- ════════════════════════════════════════════════════════════════════════════
-- Prestige Bottles — source « faits publics sourcés »
--
-- Jeu de données versionné dans le code
-- (backend/src/market-data/faits-publics.data.ts), relu en revue de code :
-- des faits publiés relevés à la main, chacun avec l'URL de sa page source.
--   - résultats d'enchères annoncés par la maison de ventes (communiqué,
--     page de résultats) ou rapportés par la presse ;
--   - transactions publiées par une bourse (Liv-ex : prix « in bond », HT) ;
--   - prix publics des monopoles d'État (Systembolaget, Vinmonopolet, Alko,
--     SAQ, LCBO…), en `prix_marchand` : contexte, jamais une vente.
-- Aucun texte ni image reproduits, aucune extraction en masse, retrait sur
-- demande d'un ayant droit (docs/donnees-faits-publics.md). Les prix passent
-- par le pipeline commun (taux BCE du jour, 75 cl, seuil de 50 €).
--
-- Idempotent : rejouable sans effet de bord.
-- ════════════════════════════════════════════════════════════════════════════

insert into public.market_sources (id, name, kind, access, homepage, required_env, produces, license_note, sync_interval_minutes) values
  ('faits-publics', 'Faits publics sourcés (résultats et prix publiés)', 'interne', 'public', null, '{}',
   '{enchere_frais_inclus,enchere_marteau,transaction_bourse,prix_marchand}',
   'Faits publiés relevés à la main, chacun avec sa page source : résultats annoncés par les maisons de ventes ou la presse, transactions publiées par une bourse, prix publics des monopoles d''État. Aucun texte ni image reproduits, aucune extraction en masse ; retrait sur demande d''un ayant droit.',
   1440)
on conflict (id) do update set
  name = excluded.name, kind = excluded.kind, access = excluded.access, homepage = excluded.homepage,
  required_env = excluded.required_env, produces = excluded.produces, license_note = excluded.license_note;
