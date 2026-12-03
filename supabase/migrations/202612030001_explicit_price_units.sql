-- Phase 1, compatible with the old server: add the unit marker only.
-- Apply the audited backfill only after the unit-aware server is deployed.
BEGIN;
DO $units$
BEGIN
IF NOT EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid='public.listings'::regclass AND attname='price_unit' AND NOT attisdropped) THEN
ALTER TABLE public.listings ADD COLUMN price_unit TEXT NOT NULL DEFAULT 'iqd'
  CHECK (price_unit IN ('iqd','thousands'));
END IF;
END $units$;
COMMIT;
