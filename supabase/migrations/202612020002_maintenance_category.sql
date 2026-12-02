-- Activate only after the compatible application is deployed. No workshop/service records are seeded.
BEGIN;
INSERT INTO public.categories(slug,name_ar,image_url,is_parts_or_accessories,sort_order)
VALUES ('maintenance','صيانة الدراجات','/src/assets/images/maintenance.svg',1,70)
ON CONFLICT(slug) DO NOTHING;
COMMIT;
