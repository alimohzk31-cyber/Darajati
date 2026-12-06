-- Optional Web Push. Apply only after deployment approval; never from app startup.
BEGIN;
CREATE TABLE IF NOT EXISTS public.app_push_subscriptions (
 id TEXT PRIMARY KEY,
 owner_hash TEXT NOT NULL,
 subscription_json TEXT NOT NULL CHECK(octet_length(subscription_json)<=4096),
 started_at TEXT NOT NULL,
 delivered_json TEXT NOT NULL DEFAULT '[]' CHECK(octet_length(delivered_json)<=40000),
 retry_after BIGINT NOT NULL DEFAULT 0,
 failures INTEGER NOT NULL DEFAULT 0
);
ALTER TABLE public.app_push_subscriptions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.app_push_subscriptions FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON public.app_push_subscriptions TO darajati_server;
DROP POLICY IF EXISTS server_access ON public.app_push_subscriptions;
CREATE POLICY server_access ON public.app_push_subscriptions FOR ALL TO darajati_server USING(true) WITH CHECK(true);
CREATE INDEX IF NOT EXISTS app_push_due ON public.app_push_subscriptions(retry_after);
CREATE INDEX IF NOT EXISTS app_push_owner ON public.app_push_subscriptions(owner_hash);
COMMIT;
