-- ════════════════════════════════════════════════════════════════════════════
-- Prestige Bottles — journal du pipeline d'ingestion par étape
--
-- Chaque passage de synchronisation ou d'import enregistre, pour chacune des
-- étapes import → nettoyage → normalisation → rapprochement → dédoublonnage
-- → stockage → journalisation : éléments entrants et sortants, refus par
-- motif et durée en millisecondes (voir docs/pipeline-donnees.md).
--
-- [{ "name": "nettoyage", "inCount": 97, "outCount": 95,
--    "rejected": { "millesime_invalide": 2 }, "durationMs": 1.2 }, …]
--
-- Idempotent : rejouable sans effet de bord.
-- ════════════════════════════════════════════════════════════════════════════

alter table public.sync_runs
  add column if not exists steps jsonb not null default '[]'::jsonb;

comment on column public.sync_runs.steps is
  'Journal par étape du pipeline : [{ name, inCount, outCount, rejected, durationMs, details? }] (docs/pipeline-donnees.md).';
