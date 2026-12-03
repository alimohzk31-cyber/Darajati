import 'dotenv/config';import fs from 'node:fs';import pg from 'pg';import assert from 'node:assert/strict';import {request} from 'playwright';
import {setup,restore,apiFor,call,image,cleanup,base} from './test-admin-inline.mjs';import {qaDatabaseSsl} from './qa-database.mjs';
const fixture={items:[],keys:new Set()};let admin,visitor,api,pool;const checks=[];
try{
 await setup();admin=await request.newContext();visitor=await request.newContext();api=await apiFor(admin);const categories=await call(api,'get','/api/categories');const data={category_id:categories.find(c=>c.slug==='bicycles').id,governorate:'بغداد',model_year:2025,condition:'used',price_iqd:60000,phone:'07701234567',description:'اختبار معزول لحماية الصور المشتركة بين الإعلانات'};
 for(let i=0;i<2;i++){const uploaded=await call(api,'post','/api/upload/images',{multipart:{images:{name:'qa.jpg',mimeType:'image/jpeg',buffer:await image(i?'#a85432':'#2358ac')}}});uploaded.urls.forEach(url=>fixture.keys.add(url.slice(1)));const created=await call(api,'post','/api/listings',{data:{...data,title:'QA-SHARED-'+Date.now()+'-'+i,images:uploaded.urls.map(url=>({url,isCover:true}))}},201);fixture.items.push(created.listing);}
 const [published,rejected]=fixture.items;await call(api,'patch',`/api/listings/${published.id}/status`,{data:{status:'approved'}});await call(api,'patch',`/api/listings/${rejected.id}/status`,{data:{status:'rejected'}});
 pool=new pg.Pool({connectionString:process.env.DATABASE_URL,ssl:qaDatabaseSsl(),max:1});
 // Only the test schema is changed; emulate the diagnosed real legacy association.
 await pool.query('UPDATE darajati_qa_20261129.listings SET images_json=$1 WHERE id=$2',[JSON.stringify(rejected.images),published.id]);
 const shared=rejected.images[0].url;for(const suffix of ['', '?w=480','?w=960']){const response=await visitor.get(base+shared+suffix);assert.equal(response.status(),200);assert.equal(response.headers()['x-darajati-media-scope'],'public');}
 checks.push('Shared photo referenced by an approved listing remains public despite its association with a rejected listing');
 assert.equal((await visitor.get(base+published.images[0].url)).status(),403);checks.push('Stale association to an approved listing does not expose an unreferenced private photo');
 await call(api,'patch',`/api/listings/${published.id}/status`,{data:{status:'rejected'}});assert.equal((await visitor.get(base+shared)).status(),403);assert.equal((await visitor.get(base+shared+'?w=480')).status(),403);checks.push('Removing the last published reference revokes original and warm thumbnail access');
 console.log(checks.map(check=>'PASS: '+check).join('\n'));fs.writeFileSync('.test-production/shared-media-results.json',JSON.stringify({success:true,checks},null,2));
}finally{if(pool)await pool.end();if(api)await cleanup(api,fixture);await admin?.dispose();await visitor?.dispose();await restore();}
