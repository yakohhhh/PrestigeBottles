-- ════════════════════════════════════════════════════════════════════════════
-- Prestige Bottles — décision du scan enregistrée avec la bouteille (#209)
--
-- Le scan d'étiquette décide « confirmer », « corriger » ou « s'abstenir »,
-- avec une raison ; la bouteille n'est ajoutée qu'après validation de
-- l'utilisateur. Ces colonnes gardent la trace de cette décision pour
-- mesurer les erreurs d'identification (corpus réel : #86). Toutes
-- facultatives : une saisie manuelle les laisse vides.
--
-- Idempotente : rejouable sans erreur ni doublon de contrainte.
-- ════════════════════════════════════════════════════════════════════════════

alter table public.cellar_bottles
  add column if not exists scan_decision text,
  add column if not exists scan_decision_reason text,
  add column if not exists scan_wine_id text,
  add column if not exists scan_engine text,
  add column if not exists scan_corrected boolean;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'cellar_bottles_scan_decision_check' and conrelid = 'public.cellar_bottles'::regclass
  ) then
    alter table public.cellar_bottles add constraint cellar_bottles_scan_decision_check
      check (scan_decision in ('confirmer', 'corriger', 's''abstenir'));
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'cellar_bottles_scan_decision_reason_check' and conrelid = 'public.cellar_bottles'::regclass
  ) then
    alter table public.cellar_bottles add constraint cellar_bottles_scan_decision_reason_check
      check (char_length(scan_decision_reason) between 1 and 500);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'cellar_bottles_scan_wine_id_check' and conrelid = 'public.cellar_bottles'::regclass
  ) then
    alter table public.cellar_bottles add constraint cellar_bottles_scan_wine_id_check
      check (char_length(scan_wine_id) <= 200 and scan_wine_id ~ '^[a-z0-9]+(-[a-z0-9]+)*$');
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'cellar_bottles_scan_engine_check' and conrelid = 'public.cellar_bottles'::regclass
  ) then
    alter table public.cellar_bottles add constraint cellar_bottles_scan_engine_check
      check (scan_engine = 'tesseract' or scan_engine ~ '^ollama:[A-Za-z0-9_.:/-]{1,100}$');
  end if;
end;
$$;

comment on column public.cellar_bottles.scan_decision is
  'Décision du scan affichée avant l''ajout : confirmer, corriger ou s''abstenir (#209).';
comment on column public.cellar_bottles.scan_decision_reason is
  'Raison de la décision du scan, telle qu''affichée (500 caractères au plus).';
comment on column public.cellar_bottles.scan_wine_id is
  'Vin du référentiel retenu au scan (slug de public.wines), confirmé ou choisi par l''utilisateur.';
comment on column public.cellar_bottles.scan_engine is
  'Moteur de lecture de l''étiquette : tesseract ou ollama:<modèle>.';
comment on column public.cellar_bottles.scan_corrected is
  'Vrai si l''utilisateur a modifié la proposition du scan avant l''ajout.';
