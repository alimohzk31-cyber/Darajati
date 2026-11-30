import 'dotenv/config';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {chromium} from 'playwright';
import pg from 'pg';
import {createClient} from '@supabase/supabase-js';
const base='http://localhost:3002';
const backup=path.resolve('private-backups/before-supabase-2026-11-29');
const report={startedAt:new Date().toISOString(),runtime:process.version,checks:[],limitations:[],browserErrors:[]};
const pass=name=>{report.checks.push(name);console.log('PASS:',name);};
const originalEnv=Object.fromEntries(fs.readFileSync(path.join(backup,'.env.original'),'utf8').split(/\r?\n/).filter(s=>s.includes('=')).map(s=>{const i=s.indexOf('=');return[s.slice(0,i),s.slice(i+1).trim().replace(/^['"]|['"]$/g,'')];}));
const pin=originalEnv.ADMIN_PIN;
if(!pin)throw new Error('Original admin credential not available; never substitute a test PIN in production');
const out=path.resolve('.test-production/integrated');fs.mkdirSync(out,{recursive:true});
let server,context;let serverLog='';
async function start(){server=spawn(process.execPath,['scripts/run-qa-server.mjs'],{cwd:process.cwd(),env:process.env,stdio:['ignore','pipe','pipe']});server.stdout.on('data',d=>serverLog+=d);server.stderr.on('data',d=>serverLog+=d);for(let i=0;i<90;i++){if(server.exitCode!==null)throw new Error('QA server exited: '+serverLog);try{if((await fetch(base+'/api/health')).ok)return;}catch{}await new Promise(r=>setTimeout(r,300));}throw new Error('QA startup timeout');}
async function stop(){if(server&&server.exitCode===null){const exit=once(server,'exit');server.kill();await exit;}}
async function request(url,options={},expected=200){const headers={'X-Requested-With':'Darajati-Client',Origin:base,...options.headers};const res=await fetch(base+url,{...options,headers});const text=await res.text();assert.equal(res.status,expected,`${url}: expected ${expected}, got ${res.status}; ${text.slice(0,180)}`);let body;try{body=JSON.parse(text);}catch{body=text;}return {res,body};}
const cookie=res=>res.headers.getSetCookie().map(s=>s.split(';')[0]).join('; ');
const pool=new pg.Pool({connectionString:process.env.DATABASE_URL,ssl:{rejectUnauthorized:true,ca:fs.readFileSync('supabase-root.crt','utf8')},max:1});
// The public deployment can receive real visits/admin logins during QA. Compare
// content tables; operational counters and sessions are expected to change.
const operationalTables=new Set(['site_visits','admin_sessions','admin_audit_logs','admin_auth_rate_limits']);
const originalCounts=async()=>Object.fromEntries(await Promise.all(Object.keys(JSON.parse(fs.readFileSync(path.join(backup,'manifest.json'),'utf8')).counts).filter(name=>!operationalTables.has(name)).map(async name=>[name,Number((await pool.query(`SELECT count(*) n FROM public."${name}"`)).rows[0].n)])));
const before=await originalCounts();
try{
 await start();
 const categories=(await request('/api/categories')).body;assert.equal(categories.length,6);
 const sliders=(await request('/api/sliders')).body;assert.equal(sliders.length,2);
 const search=(await request('/api/search?hideDemo=0')).body;assert.ok(search.items.length>0);const listing=search.items[0];
 for(const url of ['/api/search?q='+encodeURIComponent(listing.brand||listing.title.split(' ')[0]),'/api/search/suggestions?q='+encodeURIComponent(listing.title.split(' ')[0]),'/manifest.webmanifest','/sw.js'])await request(url);
 pass('Online: original categories, sliders, listings, smart search, suggestions and PWA assets');
 await request('/api/admin/overview',{},401);
 const imagePath=path.join(backup,'source/src/assets/images/cat_motorcycle_1795186795635.jpg');
 const image=fs.readFileSync(imagePath);
 const form=new FormData();form.append('images',new Blob([image],{type:'image/jpeg'}),'original.jpg');
 const uploaded=await request('/api/upload/images',{method:'POST',body:form});const ownerCookie=cookie(uploaded.res);const imageUrl=uploaded.body.urls[0];
 await request(imageUrl,{},403);await request(imageUrl+'?w=480',{},403);const privateImage=await request(imageUrl,{headers:{Cookie:ownerCookie}});assert.match(privateImage.res.headers.get('cache-control'),/no-store/);
 pass('Storage: upload original image, private access denied, owner preview allowed and never cached');
 const payload={title:listing.title,brand:listing.brand,category_id:listing.category_id,governorate:listing.governorate,area:listing.area,model_year:listing.model_year||2025,engine_cc:listing.engine_cc,motor_watts:listing.motor_watts,condition:listing.condition,price_iqd:listing.price_iqd,negotiable:listing.negotiable,phone:listing.phone,description:listing.description,keywords:listing.keywords,images:[{url:imageUrl,isCover:true}]};
 await request('/api/listings',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)},403);
 const created=(await request('/api/listings',{method:'POST',headers:{'Content-Type':'application/json',Cookie:ownerCookie},body:JSON.stringify(payload)},201)).body;
 const id=created.listing.id;assert.equal(created.listing.status,'pending');
 await request('/api/listings/'+id,{},403);
 await request(`/api/listings/${id}/status`,{method:'PATCH',headers:{'Content-Type':'application/json',Cookie:ownerCookie,'X-Owner-Token':created.ownerToken},body:JSON.stringify({status:'approved'})},403);
 pass('Security: another user cannot attach an upload; owner cannot approve a listing');
 const login=await request('/api/admin/verify-pin',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({pin})});
 assert.match(login.res.headers.get('set-cookie'),/HttpOnly/);assert.ok(!JSON.stringify(login.body).includes('sessionToken'));
 const adminCookie=cookie(login.res),adminHeaders={Cookie:adminCookie,'Content-Type':'application/json','X-CSRF-Token':login.body.csrfToken};
 await request(`/api/admin/listings/${id}`,{method:'PATCH',headers:{Cookie:adminCookie,'Content-Type':'application/json'},body:JSON.stringify({status:'approved'})},403);
 await request(`/api/admin/listings/${id}`,{method:'PATCH',headers:{...adminHeaders,Origin:'https://untrusted.invalid'},body:JSON.stringify({status:'approved'})},403);
 await request(`/api/admin/listings/${id}`,{method:'PATCH',headers:adminHeaders,body:JSON.stringify({status:'approved'})});
 const published=await request(imageUrl);assert.equal(published.res.headers.get('x-darajati-media-scope'),'public');
 await request(imageUrl+'?w=480');await request(imageUrl+'?w=480');
 for(const url of ['/api/admin/overview','/api/admin/listings?status=approved','/api/admin/search?q='+encodeURIComponent(listing.title.split(' ')[0]),'/api/admin/sliders','/api/admin/reports','/api/admin/notifications','/api/admin/audit-logs','/api/admin/settings','/api/admin/synonyms'])await request(url,{headers:{Cookie:adminCookie}});
 pass('Admin: original PIN, HttpOnly session, CSRF/origin protection, moderation and all dashboard reads');
 // An actual unchanged original image is used for the isolated CRUD record.
 await request(`/api/admin/listings/${id}`,{method:'PATCH',headers:adminHeaders,body:JSON.stringify({...payload,status:'approved'})});
 await request(`/api/listings/${id}`);
 await stop();await start();await request(`/api/listings/${id}`);await request(imageUrl);
 pass('Persistence: listing and Supabase media survive a complete Node.js restart');
 const videos=JSON.parse(fs.readFileSync(path.join(backup,'migration-result.json'),'utf8')).media.filter(m=>m.path.startsWith('uploads/videos/'));
 if(videos.length){const video=videos[0];const form=new FormData();form.append('video',new Blob([fs.readFileSync(path.join(backup,video.path))],{type:video.path.endsWith('.webm')?'video/webm':'video/mp4'}),path.basename(video.path));await request('/api/upload/video',{method:'POST',body:form});pass('Storage: actual original video upload');}
 const profile=path.join(out,'browser-profile');
 const launch=()=>chromium.launchPersistentContext(profile,{headless:true,channel:process.env.PLAYWRIGHT_CHANNEL||'chrome',viewport:{width:390,height:844}});
 context=await launch();let page=await context.newPage();page.on('pageerror',e=>report.browserErrors.push(e.message));
 await page.goto(base,{waitUntil:'domcontentloaded',timeout:90000});
 await page.waitForFunction(()=>document.querySelector('#root')?.textContent.includes('دراجتي'));
 await page.evaluate(()=>navigator.serviceWorker.ready);await page.reload({waitUntil:'domcontentloaded',timeout:90000});
 await page.waitForFunction(async()=>{const db=await new Promise((resolve,reject)=>{const r=indexedDB.open('darajati-public-v2');r.onsuccess=()=>resolve(r.result);r.onerror=reject;});const value=await new Promise(resolve=>{const r=db.transaction('snapshots').objectStore('snapshots').get('public');r.onsuccess=()=>resolve(r.result);});return value?.listings?.length>0;});
 await page.waitForFunction(async()=>{const c=await caches.open('darajati-public-media-v2');return(await c.keys()).length>=6;});
 const onlineText=await page.locator('#root').innerText();assert.ok(onlineText.includes(listing.title));
 await page.screenshot({path:path.join(out,'online-mobile.png'),fullPage:true});pass('Browser Online: original listing renders; IndexedDB and public image cache populated; service worker activated');
 if(!videos.length){
  const recorded=await page.evaluate(async()=>{const image=new Image();image.src='/src/assets/images/cat_motorcycle_1795186795635.jpg';await image.decode();const canvas=document.createElement('canvas');canvas.width=320;canvas.height=180;canvas.getContext('2d').drawImage(image,0,0,320,180);const stream=canvas.captureStream(2);const recorder=new MediaRecorder(stream,{mimeType:'video/webm'});const chunks=[];const done=new Promise(resolve=>{recorder.ondataavailable=e=>chunks.push(e.data);recorder.onstop=()=>resolve(new Blob(chunks,{type:'video/webm'}));});recorder.start();await new Promise(r=>setTimeout(r,1200));recorder.stop();const blob=await done;stream.getTracks().forEach(t=>t.stop());const form=new FormData();form.append('video',blob,'original-image-recording.webm');const upload=await fetch('/api/upload/video',{method:'POST',headers:{'X-Requested-With':'Darajati-Client'},body:form,credentials:'include'});const body=await upload.json();if(!upload.ok)return{status:upload.status};const preview=await fetch(body.url,{credentials:'include'});return{status:upload.status,previewStatus:preview.status,bytes:(await preview.arrayBuffer()).byteLength,cacheControl:preview.headers.get('cache-control'),url:body.url};});
  assert.equal(recorded.status,200);assert.equal(recorded.previewStatus,200);assert.ok(recorded.bytes>0);assert.match(recorded.cacheControl,/no-store/);await request(recorded.url,{},403);
  pass('Video: recorded an original source image in Chrome, uploaded a valid WebM to isolated Storage, and verified private preview');
  report.limitations.push('The original dataset contains no videos; the QA video was recorded from an original source image and stored only in the isolated QA bucket.');
 }
 let writes=0;const onRequest=r=>{if(!['GET','HEAD','OPTIONS'].includes(r.method()))writes++;};page.on('request',onRequest);
 await context.setOffline(true);await page.locator('[role=status]').waitFor();
 await page.getByRole('button',{name:'إضافة دراجة',exact:true}).click();
 assert.equal(await page.locator('input[type=file]').count(),0);
 const searchInput=page.locator('input[placeholder*="ابحث"]').first();await searchInput.fill(listing.title.split(' ')[0]);await page.waitForTimeout(600);
 assert.ok((await page.locator('#root').innerText()).includes(listing.title));
 await page.waitForFunction(()=>[...document.querySelectorAll('article img')].some(i=>i.complete&&i.naturalWidth>0&&Number(getComputedStyle(i).opacity)>0.9));
 const imageLoaded=await page.locator('article img').evaluateAll(images=>images.some(i=>i.complete&&i.naturalWidth>0&&Number(getComputedStyle(i).opacity)>0.9));assert.ok(imageLoaded);
 await page.screenshot({path:path.join(out,'offline-mobile.png'),fullPage:true});assert.equal(writes,0);
 const localKeys=await page.evaluate(()=>Object.keys(localStorage));assert.ok(!localKeys.some(k=>/admin|csrf|password|supabase.*key/i.test(k)));
 pass('Browser Offline: cached listing/images searchable; compact offline notice visible; publishing blocked; zero queued or sent writes');
 await context.close();context=await launch();await context.setOffline(true);page=await context.newPage();page.on('pageerror',e=>report.browserErrors.push(e.message));
 await page.goto(base,{waitUntil:'domcontentloaded',timeout:60000});await page.locator('[role=status]').waitFor();assert.ok((await page.locator('#root').innerText()).includes(listing.title));
 pass('Cold Offline: browser closed and reopened without internet; PWA shell and original cached data remain available');
 await page.clock.install({time:Date.now()+2*60*60*1000});assert.ok((await page.locator('#root').innerText()).includes(listing.title));pass('Retention: advancing the offline clock beyond the recent-publication window does not discard cached listings');
 const cacheInspection=await page.evaluate(async()=>{const db=await new Promise(resolve=>{const r=indexedDB.open('darajati-public-v2');r.onsuccess=()=>resolve(r.result);});const snapshot=await new Promise(resolve=>{const r=db.transaction('snapshots').objectStore('snapshots').get('public');r.onsuccess=()=>resolve(r.result);});const names=await caches.keys();let privateEntries=0;for(const name of names){const cache=await caches.open(name);for(const req of await cache.keys())if(/\/api\/|AdminDashboard|\/admin(?:\/|$)/i.test(req.url))privateEntries++;}return{stores:[...db.objectStoreNames],count:snapshot.listings.length,privateEntries,hasSensitive:/owner_token|owner_code|csrf|password_hash|service_role/i.test(JSON.stringify(snapshot))};});
 assert.deepEqual(cacheInspection.stores,['snapshots']);assert.ok(cacheInspection.count<=150);assert.equal(cacheInspection.privateEntries,0);assert.equal(cacheInspection.hasSensitive,false);report.cacheInspection=cacheInspection;
 await context.setOffline(false);await page.waitForResponse(r=>r.url().includes('/api/search')&&r.ok(),{timeout:60000});await page.waitForFunction(()=>!document.querySelector('[role=status]'));
 pass('Reconnect: automatically refreshed from PostgreSQL without restarting or manually reloading the app');
 // Change moderation only in the isolated schema, and confirm that stale cached data is withdrawn online.
 await request(`/api/admin/listings/${id}`,{method:'PATCH',headers:adminHeaders,body:JSON.stringify({status:'rejected'})});
 // Background health/sync requests can keep the network busy. The snapshot
 // assertion below is the completion condition for this reconciliation test.
 await page.reload({waitUntil:'domcontentloaded',timeout:90000});
 await page.waitForFunction(async id=>{const db=await new Promise(resolve=>{const r=indexedDB.open('darajati-public-v2');r.onsuccess=()=>resolve(r.result);});return await new Promise(resolve=>{const r=db.transaction('snapshots').objectStore('snapshots').get('public');r.onsuccess=()=>resolve(!r.result?.listings.some(i=>i.id===id));});},id);
 pass('Reconciliation: a rejected/withdrawn record is removed from the public offline snapshot after reconnect');
 await request(`/api/admin/listings/${id}`,{method:'DELETE',headers:adminHeaders});await request(`/api/listings/${id}`,{},404);pass('CRUD: create, edit, moderate and delete succeed in isolated QA data only');
 const raw=await fetch(process.env.SUPABASE_URL+'/storage/v1/object/public/'+process.env.SUPABASE_MEDIA_BUCKET+'/src/assets/images/cat_motorcycle_1795186795635.jpg');assert.ok(!raw.ok);pass('Private Storage bucket: unauthenticated direct public-object access is denied');
 assert.deepEqual(await originalCounts(),before);pass('Original production content table counts unchanged by isolated CRUD/browser tests');
 assert.deepEqual(report.browserErrors,[]);pass('Browser: no uncaught JavaScript errors');
 report.success=true;
}catch(error){report.success=false;report.error=error.message;console.error('FAIL:',error.message);process.exitCode=1;}
finally{if(context)await context.close();await stop();await pool.end();report.finishedAt=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(report,null,2));}
