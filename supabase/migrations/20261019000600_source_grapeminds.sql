-- ════════════════════════════════════════════════════════════════════════════
-- Prestige Bottles — source grapeminds (fiches vins, consultation à la demande)
--
-- API Wine de grapeminds (https://grapeminds.eu/wine-api) : cépages,
-- description, accords mets-vins, profil gustatif et fenêtre de dégustation
-- d'un vin, affichés sur la fiche d'une bouteille consultée par un membre
-- connecté. Clé API côté serveur (GRAPEMINDS_API_KEY).
--
-- Conditions (https://grapeminds.eu/terms-publicapi) : ni stockage ni archivage
-- permanent, ni aspiration, ni enrichissement de bases externes. Cette ligne ne
-- sert qu'à l'affichage de l'état de la source : aucune donnée grapeminds n'est
-- écrite en base, aucun connecteur ne la synchronise (voir docs/market-data.md).
--
-- Idempotent : rejouable sans effet de bord.
-- ════════════════════════════════════════════════════════════════════════════

insert into public.market_sources (id, name, kind, access, homepage, required_env, produces, license_note, sync_interval_minutes) values
  ('grapeminds', 'grapeminds (fiches vins)', 'referentiel', 'cle_api', 'https://grapeminds.eu/wine-api', '{GRAPEMINDS_API_KEY}', '{}',
   'Fiches vins (cépages, description, accords, profil gustatif, fenêtre de dégustation) consultées à la demande pour la bouteille d''un membre connecté. Conditions grapeminds : usage interne, ni stockage ni archivage permanent, ni aspiration, ni enrichissement de bases externes ou entraînement d''IA ; attribution « Données grapeminds » obligatoire. Plan gratuit : 250 appels / mois. Jamais synchronisée.', 43200)
on conflict (id) do update set
  name = excluded.name, kind = excluded.kind, access = excluded.access, homepage = excluded.homepage,
  required_env = excluded.required_env, produces = excluded.produces, license_note = excluded.license_note;
