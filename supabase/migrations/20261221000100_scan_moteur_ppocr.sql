-- Moteur de lecture PP-OCR (OCR_ENGINE=ppocr) : la trace du scan gardée sur la
-- bouteille (`cellar_bottles.scan_engine`, migration 20261123000300) accepte
-- désormais « ppocr » en plus de « tesseract » et « ollama:<modèle> ».
-- À appliquer AVANT d'activer OCR_ENGINE=ppocr : sinon l'ajout d'une bouteille
-- scannée par PP-OCR est refusé par la contrainte. Idempotente.

alter table public.cellar_bottles drop constraint if exists cellar_bottles_scan_engine_check;

alter table public.cellar_bottles add constraint cellar_bottles_scan_engine_check
  check (scan_engine in ('tesseract', 'ppocr') or scan_engine ~ '^ollama:[A-Za-z0-9_.:/-]{1,100}$');
