import fs from 'node:fs';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {start,server} from './test-installation.mjs';
const published=process.argv.includes('--public'),base=published?'https://darajati.up.railway.app':'http://localhost:3010',cue='alimohr$$';
if(!published)await start();
const browser=await chromium.launch({channel:'chrome',headless:true});const results=[];
try{for(const mobile of [false,true])for(const method of ['typing','paste']){
 const context=await browser.newContext({viewport:{width:mobile?390:1280,height:900},isMobile:mobile,hasTouch:mobile,permissions:['clipboard-read','clipboard-write']});const page=await context.newPage();let checks=0;const queries=[],errors=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(r.url().includes('/api/admin/auth-status'))checks++;if(r.url().includes('/api/search'))queries.push(decodeURIComponent(r.url()));});
 if(!published)await page.route('**/api/admin/auth-status',r=>r.fulfill({json:{authenticated:false,username:null,csrfToken:null}}));
 await page.goto(base);await page.getByRole('searchbox').first().waitFor();
 await page.evaluate(async()=>{await navigator.serviceWorker.register('/sw.js',{scope:'/',updateViaCache:'none'});await navigator.serviceWorker.ready;});await page.waitForFunction(()=>!!navigator.serviceWorker.controller);await page.reload();const input=page.getByRole('searchbox').first();await input.waitFor();
 // Reproduce a failed public health/search request; authentication is real in public mode.
 await page.route('**/api/**',r=>r.request().url().includes('/api/admin/')?r.fallback():r.fulfill({status:503,json:{error:'temporary public read failure'}}));
 await input.fill('connectivity probe');await page.waitForTimeout(700);await input.fill('');
 if(method==='typing')await input.pressSequentially(cue,{delay:100});else{await page.evaluate(value=>navigator.clipboard.writeText(value),cue);await input.focus();await input.press('Control+V');}
 const password=page.locator('input[type=password]');await password.waitFor();await page.waitForFunction(()=>!document.querySelector('input[type=password]')?.disabled);assert.equal(checks,1);assert.equal(await input.inputValue(),'');assert.ok(queries.every(q=>!q.includes(cue)));await page.waitForTimeout(400);assert.equal(await password.count(),1);
 const stored=await page.evaluate(async()=>{const cached=[];for(const name of await caches.keys()){const c=await caches.open(name);cached.push(...(await c.keys()).map(r=>r.url));}return{cached,storage:JSON.stringify([Object.entries(localStorage),Object.entries(sessionStorage)]),controlled:!!navigator.serviceWorker.controller};});assert.ok(stored.controlled);assert.ok(stored.cached.every(u=>!u.includes('/api/admin/')&&!u.includes(encodeURIComponent(cue))));assert.ok(!stored.storage.includes(cue));
 await context.setOffline(true);await page.waitForTimeout(300);assert.equal(await password.count(),0);const before=checks;await input.fill(cue);await page.waitForTimeout(300);await context.setOffline(false);await page.waitForTimeout(600);assert.equal(checks,before,'Offline entry is not replayed');assert.deepEqual(errors,[]);
 results.push({mobileViewport:mobile,method,workerControlled:true,degradedPublicReads:true,sessionChecks:1});console.log('PASS '+JSON.stringify(results.at(-1)));await context.close();
 }fs.writeFileSync('.test-production/admin-entry-real-'+(published?'published':'local')+'.json',JSON.stringify({base,results},null,2));
}finally{await browser.close();if(!published)await new Promise(resolve=>server.close(resolve));}
