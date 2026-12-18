BEGIN;
CREATE TABLE IF NOT EXISTS public.admin_device_credentials (
  credential_id TEXT PRIMARY KEY,
  public_key TEXT NOT NULL,
  sign_count BIGINT NOT NULL DEFAULT 0,
  label TEXT NOT NULL UNIQUE CHECK (label IN ('phone','laptop')),
  created_at BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS public.admin_device_enrollments (
  token_hash TEXT PRIMARY KEY,
  label TEXT NOT NULL CHECK (label IN ('phone','laptop')),
  expires_at BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS public.admin_device_challenges (
  id_hash TEXT PRIMARY KEY,
  purpose TEXT NOT NULL CHECK (purpose IN ('login', 'enroll')),
  challenge TEXT NOT NULL,
  pin_hash TEXT NOT NULL,
  enrollment_hash TEXT,
  expires_at BIGINT NOT NULL
);
ALTER TABLE public.admin_sessions ADD COLUMN IF NOT EXISTS device_id TEXT REFERENCES public.admin_device_credentials(credential_id) ON DELETE CASCADE;
ALTER TABLE public.admin_sessions ADD COLUMN IF NOT EXISTS proof_key TEXT;
CREATE TABLE IF NOT EXISTS public.admin_session_proof_nonces (
  session_hash TEXT NOT NULL REFERENCES public.admin_sessions(token_hash) ON DELETE CASCADE,
  nonce TEXT NOT NULL,
  expires_at BIGINT NOT NULL,
  PRIMARY KEY (session_hash, nonce)
);
-- Preserve legacy records for rollback until the owner has enrolled on the new release.
-- The new server rejects sessions without a verified device_id and proof_key.
ALTER TABLE public.admin_device_credentials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_device_enrollments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_device_challenges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_session_proof_nonces ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.admin_device_credentials, public.admin_device_enrollments, public.admin_device_challenges, public.admin_session_proof_nonces FROM PUBLIC, anon, authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON public.admin_device_credentials, public.admin_device_enrollments, public.admin_device_challenges, public.admin_session_proof_nonces TO darajati_server;
DROP POLICY IF EXISTS server_access ON public.admin_device_credentials;
DROP POLICY IF EXISTS server_access ON public.admin_device_enrollments;
DROP POLICY IF EXISTS server_access ON public.admin_device_challenges;
DROP POLICY IF EXISTS server_access ON public.admin_session_proof_nonces;
CREATE POLICY server_access ON public.admin_device_credentials TO darajati_server USING (true) WITH CHECK (true);
CREATE POLICY server_access ON public.admin_device_enrollments TO darajati_server USING (true) WITH CHECK (true);
CREATE POLICY server_access ON public.admin_device_challenges TO darajati_server USING (true) WITH CHECK (true);
CREATE POLICY server_access ON public.admin_session_proof_nonces TO darajati_server USING (true) WITH CHECK (true);
COMMIT;
