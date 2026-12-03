import assert from 'node:assert/strict';
import fs from 'node:fs';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {chromium} from 'playwright';

const base=process.env.TEST_BASE_URL||'http://localhost:3002';
const report={base,checks:[],errors:[]};
const pass=name=>{report.checks.push(name);console.log('PASS: '+name);};
let server,browser;
try{
 if(!process.env.TEST_BASE_URL){
  server=spawn(process.execPath,['scripts/run-qa-server.mjs'],{stdio:'ignore'});
  let ready=false;
  for(let i=0;i<90;i++){try{if((await fetch(base+'/api/health')).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,300));}
  assert.ok(ready,'QA server ready');
 }
 browser=await chromium.launch({headless:true,channel:'chrome'});
 // Block the worker only in these fault-injection tests so routing controls every API request.
 // Real worker/IndexedDB/cold-offline tests run separately against the deployed site.
 const context=await browser.newContext({serviceWorkers:'block'});
 const page=await context.newPage();page.on('pageerror',e=>report.errors.push(e.message));
 let mode='slow',healthCalls=0,writes=0;
 await context.route('**/api/**',async route=>{
  const request=route.request();const health=new URL(request.url()).pathname==='/api/health';
  if(health)healthCalls++;
  if(!['GET','HEAD','OPTIONS'].includes(request.method()))writes++;
  const current=mode;
  if(current==='outage')return route.fulfill({status:503,contentType:'application/json',body:'{"error":"injected outage"}'});
  if(current==='slow-read'&&new URL(request.url()).pathname==='/api/search')await new Promise(r=>setTimeout(r,12000));
  if(health&&(current==='slow'||current==='stale')){
   await new Promise(r=>setTimeout(r,5500));
   await route.fulfill({status:current==='stale'?503:200,headers:{'Content-Type':'application/json','X-Darajati-Live':'1','Cache-Control':'no-store'},body:JSON.stringify({ok:current!=='stale',ts:Date.now()})}).catch(()=>{});return;
  }
  return route.continue();
 });
 await page.addInitScript(()=>{
  window.__offlineWarnings=[];
  new MutationObserver(()=>{if(document.querySelector('[data-connectivity-banner]'))window.__offlineWarnings.push(Date.now());}).observe(document,{childList:true,subtree:true});
 });
 await page.goto(base,{waitUntil:'domcontentloaded'});await page.waitForSelector('article',{timeout:60000});
 await page.waitForTimeout(6500);
 assert.equal(await page.locator('[data-connectivity-banner]').count(),0,'slow healthy server must remain online');
 assert.equal(await page.evaluate(()=>window.__offlineWarnings.length),0,'a healthy delayed probe must not flash Offline');
 pass('Fresh browser: healthy 5.5-second probe does not trigger false Offline');

 mode='stale';const startingCalls=healthCalls;
 await page.evaluate(()=>{for(let i=0;i<5;i++)window.dispatchEvent(new Event('focus'));});
 await page.waitForTimeout(100);
 const response=page.waitForResponse(r=>r.url().includes('/api/search?')&&r.ok());
 await page.locator('input[placeholder*="ابحث"]').first().fill('دايوان');await response;
 await page.waitForTimeout(6000);
 assert.equal(healthCalls-startingCalls,1,'concurrent focus events share one probe');
 assert.equal(await page.locator('[data-connectivity-banner]').count(),0,'old probe failure must not override newer API success');
 pass('Concurrent probes coalesce; stale health failure cannot override newer successful API');

 mode='slow-read';const warningCount=await page.evaluate(()=>window.__offlineWarnings.length);
 const slowResponse=page.waitForResponse(r=>r.url().includes('/api/search?')&&r.ok(),{timeout:45000});
 await page.locator('input[placeholder*="ابحث"]').first().fill('دايوان عظم');await slowResponse;
 await page.waitForTimeout(500);
 assert.equal(await page.evaluate(()=>window.__offlineWarnings.length),warningCount);
 pass('A healthy 12-second data request completes without switching Offline');

 mode='outage';const writesBefore=writes;
 await page.evaluate(()=>window.dispatchEvent(new Event('focus')));await page.waitForTimeout(14000);assert.equal(await page.locator('[data-connectivity-banner]').count(),0);
 assert.equal(await page.evaluate(()=>navigator.onLine),true);
 await page.getByRole('button',{name:'إضافة دراجة',exact:true}).click();assert.equal(await page.locator('input[type=file]').count(),0);assert.equal(writes,writesBefore);
 pass('503 outage does not claim internet disconnection; publishing stays blocked');
 mode='healthy';const refreshed=page.waitForResponse(r=>r.url().includes('/api/search')&&r.ok(),{timeout:60000});
 await page.evaluate(()=>window.dispatchEvent(new Event('focus')));await refreshed;await page.waitForFunction(()=>!document.querySelector('[data-connectivity-banner]'));
 pass('Recovery clears warning and synchronizes listings without reload');
 await context.setOffline(true);await page.locator('[data-connectivity-banner]').waitFor();
 await context.setOffline(false);await page.waitForFunction(()=>!document.querySelector('[data-connectivity-banner]'),{},{timeout:8000});
 pass('Actual browser Offline/Online transitions still work');
 assert.deepEqual(report.errors,[]);report.success=true;
}catch(error){report.success=false;report.error=error.message;console.error('FAIL:',error.message);process.exitCode=1;}
finally{
 if(browser)await browser.close();
 if(server&&server.exitCode===null){const stopped=once(server,'exit');server.kill();await stopped;}
 fs.mkdirSync('.test-production',{recursive:true});fs.writeFileSync('.test-production/connectivity-results.json',JSON.stringify(report,null,2));
}
