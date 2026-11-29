BEGIN;
ALTER TABLE public.listings ADD COLUMN IF NOT EXISTS published_at TEXT;
UPDATE public.listings SET published_at=updated_at WHERE status IN ('approved','sold') AND published_at IS NULL;
CREATE OR REPLACE FUNCTION public.darajati_publication_time() RETURNS trigger LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
BEGIN
 IF NEW.status IN ('approved','sold') THEN
  IF TG_OP='INSERT' THEN
   NEW.published_at:=coalesce(NEW.published_at,to_char(CURRENT_TIMESTAMP AT TIME ZONE 'UTC','YYYY-MM-DD HH24:MI:SS'));
  ELSIF OLD.status NOT IN ('approved','sold') THEN
   NEW.published_at:=to_char(CURRENT_TIMESTAMP AT TIME ZONE 'UTC','YYYY-MM-DD HH24:MI:SS');
  END IF;
 END IF;
 RETURN NEW;
END; $$;
REVOKE ALL ON FUNCTION public.darajati_publication_time() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.darajati_publication_time() TO darajati_server;
DROP TRIGGER IF EXISTS darajati_publication_time ON public.listings;
CREATE TRIGGER darajati_publication_time BEFORE INSERT OR UPDATE OF status ON public.listings FOR EACH ROW EXECUTE FUNCTION public.darajati_publication_time();
COMMIT;
