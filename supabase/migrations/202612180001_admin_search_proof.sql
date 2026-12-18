BEGIN;
ALTER TABLE public.admin_device_credentials
 ADD COLUMN IF NOT EXISTS search_proof_key TEXT UNIQUE,
 ADD COLUMN IF NOT EXISTS search_proof_time BIGINT NOT NULL DEFAULT 0,
 ADD COLUMN IF NOT EXISTS search_window_start BIGINT NOT NULL DEFAULT 0,
 ADD COLUMN IF NOT EXISTS search_window_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE public.admin_device_challenges
 ADD COLUMN IF NOT EXISTS login_device_id TEXT REFERENCES public.admin_device_credentials(credential_id) ON DELETE CASCADE;
COMMIT;
