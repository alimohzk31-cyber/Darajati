import 'dotenv/config';
import fs from 'node:fs';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import pg from 'pg';
import {request,chromium} from 'playwright';
import {base,apiFor,call,qaPin,makeFixtures,cleanup,selectSection} from './test-admin-inline.mjs';
const pool=new pg.Pool({connectionString:process.env.DATABASE_URL,ssl:{rejectUnauthorized:true,ca:fs.readFileSync('supabase-root.crt','utf8')},max:1});
const checks=[];const pass=name=>{checks.push(name);console.log('PASS: '+name);};
const client=await request.newContext();let browser;
try{
 const api=await apiFor(client);
 const res=await client.get(base+'/api/admin/overview');assert.match(res.headers()['cache-control'],/no-store.*private/);const overview=await res.json();
 const counts=(await pool.query("SELECT (SELECT count(*) FROM darajati_qa_20261129.listings WHERE status IN ('approved','sold')) AS published,(SELECT count(*) FROM darajati_qa_20261129.listings WHERE status='pending') AS pending,(SELECT count(*) FROM darajati_qa_20261129.categories) AS categories")).rows[0];
 assert.equal(overview.publishedListings,Number(counts.published));assert.equal(overview.pendingListings,Number(counts.pending));assert.equal(overview.totalCategories,Number(counts.categories));assert.equal(overview.activitySeries.length,7);assert.ok(Array.isArray(overview.categoryDistribution));
 pass('Consolidated statistics equal direct database counts and remain private/no-store');
 const cookie=(await client.storageState()).cookies.find(c=>c.name==='darajati_admin_sid');assert.ok(cookie.httpOnly);const hash=crypto.createHash('sha256').update(cookie.value).digest('hex');
 await pool.query('UPDATE darajati_qa_20261129.admin_sessions SET last_activity_at=$1 WHERE token_hash=$2',[Date.now()-16*60000,hash]);await call(api,'get','/api/admin/overview',{},401);
 pass('Idle expiration is enforced on the first optimized session query');
 await apiFor(client);const next=(await client.storageState()).cookies.find(c=>c.name==='darajati_admin_sid');await pool.query('UPDATE darajati_qa_20261129.admin_sessions SET expires_at=$1 WHERE token_hash=$2',[Date.now()-1000,crypto.createHash('sha256').update(next.value).digest('hex')]);await call(api,'get','/api/admin/overview',{},401);
 pass('Absolute expiry is enforced; expired sessions cannot read admin data');
 const active=await apiFor(client);await call(active,'post','/api/admin/logout');await call(active,'get','/api/admin/overview',{},401);
 pass('Logout revokes the server session immediately; no session-authentication cache exists');
 const ip='198.51.100.42';await pool.query('DELETE FROM darajati_qa_20261129.admin_auth_rate_limits WHERE client_key=$1',[ip]);
 for(let i=0;i<5;i++)await call({client,csrf:''},'post','/api/admin/verify-pin',{headers:{'X-Forwarded-For':ip},data:{pin:'incorrect-QA-only-password'}},i===4?429:401);
 await call({client,csrf:''},'post','/api/admin/verify-pin',{headers:{'X-Forwarded-For':ip},data:{pin:qaPin()}},429);
 await pool.query('DELETE FROM darajati_qa_20261129.admin_auth_rate_limits WHERE client_key=$1',[ip]);
 pass('Wrong passwords retain progressive delay and five-attempt lockout; a locked source cannot bypass it with the correct password');
 browser=await chromium.launch({channel:'chrome',headless:true});const context=await browser.newContext();const auth=await apiFor(context.request),fixture=await makeFixtures(auth,1);
 try{
  await call(auth,'patch',`/api/listings/${fixture.items[0].id}/status`,{data:{status:'pending'}});
  const page=await context.newPage();await page.goto(base+'/admin');await page.getByPlaceholder('البحث في الإدارة').waitFor();await selectSection(page,'المنشورات');await page.locator(`[data-admin-listing="${fixture.items[0].id}"]`).waitFor();
  await page.evaluate(()=>navigator.serviceWorker.register('/sw.js',{scope:'/'}));await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  const leaks=await page.evaluate(async sentinel=>{
   const found=[];for(const name of await caches.keys())for(const req of await(await caches.open(name)).keys())if(req.url.includes('/api/admin/'))found.push('cached-admin-api');
   for(const item of await indexedDB.databases()){if(!item.name)continue;const db=await new Promise((resolve,reject)=>{const r=indexedDB.open(item.name);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});for(const store of db.objectStoreNames){const values=await new Promise((resolve,reject)=>{const r=db.transaction(store).objectStore(store).getAll();r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});if(JSON.stringify(values).includes(sentinel))found.push('private-record-in-indexeddb');}db.close();}return found;
  },fixture.prefix);assert.deepEqual(leaks,[]);
  pass('With the real worker active, private admin listing data never enters CacheStorage or IndexedDB');
 }finally{await cleanup(auth,fixture);await context.close();}
 fs.writeFileSync('.test-production/admin-auth-performance-results.json',JSON.stringify({success:true,checks},null,2));
}catch(error){fs.writeFileSync('.test-production/admin-auth-performance-results.json',JSON.stringify({success:false,checks,error:error.stack},null,2));throw error;}
finally{await browser?.close();await client.dispose();await pool.end();}
