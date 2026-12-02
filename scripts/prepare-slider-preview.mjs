import fs from 'node:fs';
import {marketingSlides} from '../src/data/marketingSlides.ts';
fs.mkdirSync('release/slider-preview',{recursive:true});
const slides=marketingSlides;
fs.mkdirSync('release/slider-preview/images',{recursive:true});
for(const slide of slides)fs.copyFileSync('public'+slide.image_url,'release/slider-preview/images/'+slide.image_url.split('/').pop());
const page=`<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>تصاميم دراجتي العشرون</title><style>body{margin:24px;background:#081a30;color:white;font-family:Tahoma,Arial}main{display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:20px}figure{margin:0}section{position:relative;aspect-ratio:3.4;overflow:hidden;border-radius:16px}img{width:100%;height:100%;object-fit:cover}.copy{position:absolute;right:1%;top:15%;width:42%;text-align:center}h2{font-size:clamp(15px,2vw,25px);margin:0}p{font-size:12px}figcaption{text-align:center;padding:8px;color:#ff9d50}</style><h1>دراجتي — 20 تصميماً إعلانياً</h1><p>صور تسويقية مولّدة، وليست منشورات بيع حقيقية.</p><main>${slides.map((s,i)=>`<figure><section><img src="images/${s.image_url.split('/').pop()}" alt="${s.subtitle}" loading="lazy"><div class="copy"><h2>${s.title}</h2><p>${s.subtitle}</p></div></section><figcaption>${i+1} / 20 — ${s.subtitle}</figcaption></figure>`).join('')}</main></html>`;
fs.writeFileSync('release/slider-preview/index.html',page);
const quote=s=>"'"+s.replaceAll("'","''")+"'";
const sql=`-- Marketing campaign only. Existing artwork records are retained, inactive.
-- Run once after deploying compatible static assets. No customer listing is changed.
DO $campaign$
BEGIN
 IF NOT EXISTS (SELECT 1 FROM public.sliders WHERE image_url='/marketing/slider-v1/01.webp') THEN
  UPDATE public.sliders SET is_active=0 WHERE is_active<>0;
  INSERT INTO public.sliders(title,subtitle,image_url,link_category_id,sort_order,is_active) VALUES
${slides.map(s=>`  (${quote(s.title)},${quote(s.subtitle)},${quote(s.image_url)},NULL,${s.sort_order},1)`).join(',\n')};
 END IF;
END $campaign$;
`;
fs.writeFileSync('supabase/migrations/202612020003_marketing_slider.sql',sql);
console.log('Prepared 20-slide gallery and idempotent campaign migration');
