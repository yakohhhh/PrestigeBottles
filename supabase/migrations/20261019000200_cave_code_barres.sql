-- ════════════════════════════════════════════════════════════════════════════
-- Prestige Bottles — code-barres des bouteilles de cave
--
-- Code EAN lu au scan : permet de retrouver les prix observés de la bouteille
-- (Open Prices, référentiel par code-barres) sans dépendre du nom lu par OCR.
-- ════════════════════════════════════════════════════════════════════════════

alter table public.cellar_bottles
  add column if not exists barcode text check (barcode ~ '^(\d{8}|\d{12,14})$');

create index if not exists cellar_bottles_barcode_idx on public.cellar_bottles (barcode) where barcode is not null;
