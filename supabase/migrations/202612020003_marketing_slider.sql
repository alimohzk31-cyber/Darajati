-- Marketing campaign only. Existing artwork records are retained, inactive.
-- Run once after deploying compatible static assets. No customer listing is changed.
DO $campaign$
BEGIN
 IF NOT EXISTS (SELECT 1 FROM public.sliders WHERE image_url='/marketing/slider-v1/01.webp') THEN
  UPDATE public.sliders SET is_active=0 WHERE is_active<>0;
  INSERT INTO public.sliders(title,subtitle,image_url,link_category_id,sort_order,is_active) VALUES
  ('دراجتك الجاية هنا','دراجات رياضية فائقة السرعة','/marketing/slider-v1/01.webp',NULL,0,1),
  ('من العراق إلى كل العالم','دراجات السباق','/marketing/slider-v1/02.webp',NULL,1,1),
  ('عالم الدراجات بين إيديك','الدراجات السياحية الفاخرة','/marketing/slider-v1/03.webp',NULL,2,1),
  ('لكل طريق دراجة','دراجات المغامرات والسفر','/marketing/slider-v1/04.webp',NULL,3,1),
  ('قوتك تبدأ من دراجتك','دراجات الطرق الوعرة','/marketing/slider-v1/05.webp',NULL,4,1),
  ('شغفك بالدراجات يجمعنا','الدراجات الكلاسيكية الحديثة','/marketing/slider-v1/06.webp',NULL,5,1),
  ('بيع واشتري بكل سهولة','دراجات كروزر','/marketing/slider-v1/07.webp',NULL,6,1),
  ('تواصل مباشرة مع البائع','دراجات نارية عملية','/marketing/slider-v1/08.webp',NULL,7,1),
  ('انطلق نحو المستقبل','دراجات نارية مستقبلية','/marketing/slider-v1/09.webp',NULL,8,1),
  ('دراجتك الجاية هنا','سكوترات رياضية','/marketing/slider-v1/10.webp',NULL,9,1),
  ('اكتشف عالم الدراجات الكهربائية','دراجات نارية كهربائية','/marketing/slider-v1/11.webp',NULL,10,1),
  ('قوتك تبدأ من دراجتك','دراجات كهربائية رياضية','/marketing/slider-v1/12.webp',NULL,11,1),
  ('انطلق نحو المستقبل','سكوترات كهربائية حديثة','/marketing/slider-v1/13.webp',NULL,12,1),
  ('عالم الدراجات بين إيديك','دراجات كهربائية قابلة للطي','/marketing/slider-v1/14.webp',NULL,13,1),
  ('لكل طريق دراجة','دراجات كهربائية جبلية','/marketing/slider-v1/15.webp',NULL,14,1),
  ('شغفك بالدراجات يجمعنا','دراجات كهربائية بإطارات عريضة','/marketing/slider-v1/16.webp',NULL,15,1),
  ('من العراق إلى كل العالم','دراجات كهربائية ثلاثية العجلات','/marketing/slider-v1/17.webp',NULL,16,1),
  ('بيع واشتري بكل سهولة','دراجات كهربائية فاخرة','/marketing/slider-v1/18.webp',NULL,17,1),
  ('تواصل مباشرة مع البائع','دراجات كهربائية للتوصيل','/marketing/slider-v1/19.webp',NULL,18,1),
  ('انطلق نحو المستقبل','دراجات كهربائية مستقبلية','/marketing/slider-v1/20.webp',NULL,19,1);
 END IF;
END $campaign$;
