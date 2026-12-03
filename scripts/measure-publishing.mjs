import fs from 'node:fs';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import {request} from 'playwright';
import {setup,restore,apiFor,call,cleanup} from './test-admin-inline.mjs';
const label=process.argv[2]||'before';
const fixture={items:[],keys:new Set()};
let client;
const report={label,samples:[]};
try {
 await setup(); client=await request.newContext(); const api=await apiFor(client);
 const categories=await call(api,'get','/api/categories');
 const bytes=await sharp({create:{width:2400,height:1800,channels:3,background:'#3276ac'}}).jpeg({quality:92}).toBuffer();
 for(let i=0;i<3;i++) {
  const row={}; let at=performance.now();
  const multipart=new FormData();
  for(let n=0;n<3;n++)multipart.append('images',new Blob([bytes],{type:'image/jpeg'}),'qa.jpg');
  // Playwright supports repeated multipart fields through FormData.
  const uploaded=await call(api,'post','/api/upload/images',{multipart});
  row.uploadMs=Math.round(performance.now()-at); uploaded.urls.forEach(u=>fixture.keys.add(u.slice(1)));
  const data={title:`QA-PERFORMANCE-${Date.now()}-${i}`,category_id:categories.find(c=>c.slug==='bicycles').id,governorate:'بغداد',area:'اختبار',model_year:2025,condition:'used',price_iqd:60000,phone:'07701234567',description:'إعلان اختبار أداء معزول فقط',images:uploaded.urls.map((url,n)=>({url,isCover:n===0}))};
  at=performance.now();const created=await call(api,'post','/api/listings',{data},201);row.createMs=Math.round(performance.now()-at);fixture.items.push(created.listing);assert.equal(created.listing.price_iqd,60000);
  at=performance.now();await call(api,'patch',`/api/listings/${created.listing.id}/status`,{data:{status:'approved'}});row.approveMs=Math.round(performance.now()-at);
  at=performance.now();await call(api,'delete',`/api/admin/listings/${created.listing.id}`);row.deleteMs=Math.round(performance.now()-at);
  fixture.items.pop(); report.samples.push(row);console.log(JSON.stringify(row));
 }
 report.success=true;
} finally {
 if(client){try{await cleanup(await apiFor(client),fixture);}finally{await client.dispose();}}
 await restore();fs.writeFileSync(`.test-production/publishing-${label}.json`,JSON.stringify(report,null,2));
}
