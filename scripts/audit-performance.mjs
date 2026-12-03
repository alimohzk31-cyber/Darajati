import 'dotenv/config';
import fs from 'node:fs';
import pg from 'pg';
import {createClient} from '@supabase/supabase-js';
const pool=new pg.Pool({connectionString:process.env.DATABASE_URL,max:2,ssl:{rejectUnauthorized:true,ca:fs.readFileSync('supabase-root.crt','utf8')}});
const storage=createClient(process.env.SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false}}).storage.from(process.env.SUPABASE_MEDIA_BUCKET||'darajati-media');
const report={at:new Date().toISOString(),media:[],failures:[]};
try{
 report.connection={pooler:new URL(process.env.DATABASE_URL).hostname.endsWith('.pooler.supabase.com'),port:new URL(process.env.DATABASE_URL).port};
 report.indexes=(await pool.query("SELECT tablename,indexname,indexdef FROM pg_indexes WHERE schemaname='public' ORDER BY tablename,indexname")).rows;
 report.counts=(await pool.query('SELECT status,count(*)::int n FROM public.listings GROUP BY status')).rows;
 const rows=(await pool.query('SELECT id,images_json,video_url,status FROM public.listings ORDER BY id')).rows;
 const refs=new Map();for(const row of rows){for(const image of JSON.parse(row.images_json||'[]')){const url=typeof image==='string'?image:image.url;if(!refs.has(url))refs.set(url,[]);refs.get(url).push(row.id);}if(row.video_url)refs.set(row.video_url,[row.id]);}
 for(const row of (await pool.query('SELECT image_url FROM public.categories UNION SELECT image_url FROM public.sliders')).rows)if(row.image_url)refs.set(row.image_url,[]);
 for(const [url,listingIds] of refs){
  let key=url.replace(/^\//,'');const item={listingIds,legacyOrigin:false,signed:false};
  if(/^https?:/.test(url)){const u=new URL(url);item.legacyOrigin=u.hostname==='darajati-production.up.railway.app';item.signed=u.pathname.includes('/object/sign/');
   if(/\.supabase\.co$/.test(u.hostname)){const parts=u.pathname.match(/\/object\/(?:public|sign)\/[^/]+\/(.+)/);if(parts)key=decodeURIComponent(parts[1]);else {item.external=true;report.media.push(item);continue;}}
   else if(/darajati(?:-production)?\.up\.railway\.app/.test(u.hostname))key=u.pathname.slice(1);else {item.external=true;report.media.push(item);continue;}
  }
  if(key.startsWith('marketing/')||key.startsWith('src/assets/')){
   // These are application artwork, shipped with the web build, not Storage objects.
   const t=performance.now();const response=await fetch((process.env.TEST_BASE_URL||'https://darajati.up.railway.app')+'/'+key);item.source='application';item.key=key;item.ms=Math.round(performance.now()-t);item.ok=response.ok;item.bytes=(await response.arrayBuffer()).byteLength;if(!response.ok)report.failures.push({key,listingIds,status:response.status});report.media.push(item);continue;
  }
  const t=performance.now();const {data,error}=await storage.download(key);item.key=key;item.ms=Math.round(performance.now()-t);item.ok=!error;item.bytes=data?.size||0;
  if(error)report.failures.push({key,listingIds,status:error.statusCode||error.status||null});report.media.push(item);
 }
 report.queryPlan=(await pool.query("EXPLAIN (ANALYZE,BUFFERS,FORMAT JSON) SELECT l.*,c.name_ar FROM public.listings l JOIN public.categories c ON c.id=l.category_id WHERE l.status IN ('approved','sold') ORDER BY l.created_at DESC,l.id DESC")).rows;
 report.success=report.failures.length===0;
 fs.mkdirSync('.test-production',{recursive:true});fs.writeFileSync('.test-production/media-database-audit.json',JSON.stringify(report,null,2));
 console.log(JSON.stringify({success:report.success,connection:report.connection,counts:report.counts,media:report.media.length,failures:report.failures,indexes:report.indexes.length}));
}catch(e){console.error('Audit failed:',e.code||e.name);process.exitCode=1;}finally{await pool.end();}
