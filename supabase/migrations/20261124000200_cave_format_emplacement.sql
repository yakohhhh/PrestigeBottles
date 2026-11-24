-- ════════════════════════════════════════════════════════════════════════════
-- Prestige Bottles — format et emplacement d'une bouteille de cave (#256)
--
-- L'écran « Modifier la bouteille » saisit le format (la cote, calculée pour
-- 75 cl, est multipliée par le facteur du format : un magnum vaut deux
-- bouteilles) et l'emplacement en cave (texte libre, « Cave, casier B3 »).
-- Codes de format : ceux du moteur de cote (BOTTLE_FORMATS,
-- backend/src/market/market-source.interface.ts ; BOTTLE_FORMAT_CODES,
-- backend/src/shared/types.ts). Toutes deux facultatives : absentes, la
-- bouteille est une 75 cl sans emplacement.
--
-- Idempotente : rejouable sans erreur ni doublon de contrainte.
-- ════════════════════════════════════════════════════════════════════════════

alter table public.cellar_bottles
  add column if not exists format text,
  add column if not exists emplacement text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'cellar_bottles_format_check' and conrelid = 'public.cellar_bottles'::regclass
  ) then
    alter table public.cellar_bottles add constraint cellar_bottles_format_check
      check (format in ('demi-bouteille', 'bouteille', 'magnum', 'double-magnum', 'jeroboam', 'rehoboam', 'mathusalem', 'imperiale'));
  end if;
  if not exists (
    select 1 from pg_constraint
    where conname = 'cellar_bottles_emplacement_check' and conrelid = 'public.cellar_bottles'::regclass
  ) then
    alter table public.cellar_bottles add constraint cellar_bottles_emplacement_check
      check (char_length(emplacement) between 1 and 120);
  end if;
end;
$$;

comment on column public.cellar_bottles.format is
  'Format de la bouteille (bouteille, magnum…) ; absent = 75 cl. La cote est multipliée par son facteur (#256).';
comment on column public.cellar_bottles.emplacement is
  'Emplacement en cave saisi par le membre, texte libre de 120 caractères au plus (#256).';
