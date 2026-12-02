-- Additive migration. Existing customers/listings are not updated or deleted.
BEGIN;
ALTER TABLE public.listings ADD COLUMN IF NOT EXISTS service_details JSONB;
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conname='listings_service_details_check' AND conrelid='public.listings'::regclass) THEN
  ALTER TABLE public.listings ADD CONSTRAINT listings_service_details_check CHECK(service_details IS NULL OR (
   jsonb_typeof(service_details)='object' AND service_details ?& ARRAY['service_type','workshop_address','working_hours']
   AND jsonb_typeof(service_details->'service_type')='string'
   AND service_details->>'service_type' IN ('الصيانة العامة','تصليح المحركات','الصيانة الكهربائية','تبديل الزيوت والفلاتر','صيانة الدراجات الكهربائية','صيانة الدراجات الهوائية','تصليح الإطارات والفرامل','خدمات الصيانة الأخرى')
   AND jsonb_typeof(service_details->'workshop_address')='string' AND char_length(btrim(service_details->>'workshop_address')) BETWEEN 3 AND 240
   AND jsonb_typeof(service_details->'working_hours')='string' AND char_length(service_details->>'working_hours')<=160
   AND model_year IS NULL AND engine_cc IS NULL AND motor_watts IS NULL AND price_iqd BETWEEN 0 AND 1000000000
  ));
 END IF;
END $$;
COMMIT;
