import fs from 'node:fs';import path from 'node:path';import http from 'node:http';import assert from 'node:assert/strict';import {spawnSync} from 'node:child_process';import {chromium} from 'playwright';
const qa='.test-production/auto-update';fs.mkdirSync(qa,{recursive:true});
function copy(source,target){fs.mkdirSync(target,{recursive:true});for(const item of fs.readdirSync(source,{withFileTypes:true})){const from=path.join(source,item.name),to=path.join(target,item.name);if(item.isDirectory())copy(from,to);else fs.copyFileSync(from,to);}}
// Real independent release builds, not a mocked worker/version event.
for(let i=1;!process.argv.includes('--reuse-builds')&&i<=3;i++){
 const run=spawnSync(process.execPath,['--require','./scripts/node-os-compat.cjs','scripts/build-client.mjs'],{env:{...process.env,PATH:path.dirname(process.execPath)+';'+process.env.PATH},encoding:'utf8'});
 fs.writeFileSync(`${qa}/build-${i}.log`,run.stdout+run.stderr);assert.equal(run.status,0);
 copy('dist',`${qa}/v${i}`);
}
let revision=1,marketing=0;const base='http://localhost:3012';
const server=http.createServer((req,res)=>{
 const u=new URL(req.url,base);res.setHeader('Cache-Control','no-cache, max-age=0, must-revalidate');
 if(u.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.setHeader('X-Darajati-Live','1');return res.end(u.pathname==='/api/health'?'{"ok":true}':u.pathname==='/api/search'?'{"items":[],"near":[],"chips":[]}':'[]');}
 if(u.pathname.includes('/marketing/'))marketing++;
 const root=path.resolve(`${qa}/v${revision}`),file=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));
 if(!file.startsWith(root+path.sep)||!fs.existsSync(file)){res.statusCode=404;return res.end();}
 res.setHeader('Content-Type',({'.js':'application/javascript','.html':'text/html','.css':'text/css','.webp':'image/webp','.webmanifest':'application/manifest+json'})[path.extname(file)]||'application/octet-stream');res.end(fs.readFileSync(file));
});
await new Promise(r=>server.listen(3012,'127.0.0.1',r));const browser=await chromium.launch({channel:'chrome',headless:true});const checks=[];
const entry=p=>p.evaluate(()=>document.querySelector('script[type="module"][src]').src);
try{
 for(const width of [390,1280]){
  revision=1;const c=await browser.newContext({viewport:{width,height:844}});let p=await c.newPage();await p.goto(base);await p.locator('.lab-discover').waitFor();
  await p.evaluate(async()=>{await navigator.serviceWorker.register('/sw.js',{updateViaCache:'none'});await navigator.serviceWorker.ready;});await p.waitForFunction(()=>!!navigator.serviceWorker.controller);
  await p.evaluate(async()=>{localStorage.setItem('update-draft','saved draft');localStorage.setItem('update-favorite','42');document.cookie='qa-session=preserved; SameSite=Strict';const db=await new Promise(r=>{const q=indexedDB.open('update-qa',1);q.onupgradeneeded=()=>q.result.createObjectStore('saved');q.onsuccess=()=>r(q.result);});await new Promise(r=>{const t=db.transaction('saved','readwrite');t.objectStore('saved').put('offline-row','row');t.oncomplete=r;});db.close();for(let i=1;i<=20;i++)await fetch('/marketing/slider-v1/'+String(i).padStart(2,'0')+'.webp');});
  const old=await entry(p);const busy=await c.newPage();await busy.goto(base);await busy.locator('.lab-discover').waitFor();await busy.evaluate(()=>{const form=document.createElement('form');form.id='update-busy-test';form.setAttribute('aria-busy','true');document.body.append(form);});
  const input=p.getByRole('searchbox').first();await input.fill('test draft');await input.focus();revision=2;
  await p.evaluate(async()=>{const r=await navigator.serviceWorker.ready;await r.update();});await p.waitForTimeout(3000);assert.equal(await entry(p),old);assert.equal(await input.inputValue(),'test draft');
  const names=await p.evaluate(()=>caches.keys());assert.ok(names.filter(n=>n.startsWith('darajati-precache')).length>=2);
  await input.blur();await p.waitForFunction(old=>document.querySelector('script[type="module"][src]').src!==old,old,{timeout:25000});
  const second=await entry(p);await p.waitForTimeout(2500);assert.equal(await entry(p),second);
  assert.equal(await entry(busy),old);assert.equal(await busy.evaluate(async url=>(await fetch(url)).status,old),200);
  assert.ok((await p.evaluate(()=>caches.keys())).filter(n=>n.startsWith('darajati-precache')).length>=2);
  await busy.evaluate(()=>{document.querySelector('#update-busy-test').remove();dispatchEvent(new Event('focus'));});await busy.waitForFunction(old=>document.querySelector('script[type="module"][src]').src!==old,old,{timeout:25000});await busy.close();
  await p.evaluate(async()=>{for(let i=1;i<=20;i++)await fetch('/marketing/slider-v1/'+String(i).padStart(2,'0')+'.webp');});const before=marketing;
  await c.setOffline(true);revision=3;await p.reload();await p.locator('.lab-discover').waitFor();assert.equal(await entry(p),second);
  await c.setOffline(false);await p.evaluate(()=>dispatchEvent(new Event('online')));await p.waitForFunction(old=>document.querySelector('script[type="module"][src]').src!==old,second,{timeout:30000});
  await p.evaluate(async()=>{for(let i=1;i<=20;i++)await fetch('/marketing/slider-v1/'+String(i).padStart(2,'0')+'.webp');});assert.equal(marketing,before);
  await p.waitForFunction(async()=>(await caches.keys()).filter(n=>n.startsWith('darajati-precache')).length===1,null,{timeout:20000});
  assert.equal(await p.evaluate(()=>localStorage.getItem('update-draft')),'saved draft');assert.equal(await p.evaluate(()=>localStorage.getItem('update-favorite')),'42');assert.ok((await c.cookies()).some(v=>v.name==='qa-session'));
  assert.equal(await p.evaluate(async()=>{const db=await new Promise(r=>{const q=indexedDB.open('update-qa');q.onsuccess=()=>r(q.result);});return new Promise(r=>{const q=db.transaction('saved').objectStore('saved').get('row');q.onsuccess=()=>{r(q.result);db.close();};});}),'offline-row');
  await p.close();p=await c.newPage();await c.setOffline(true);await p.goto(base);await p.locator('.lab-discover').waitFor();await c.close();checks.push({width,typingDeferred:true,busySecondDocumentPreserved:true,oldChunkAccessible:true,sequentialUpdates:2,offlineReconnect:true,coldPageReopen:true,storagePreserved:true,marketingNotRefetched:true,obsoleteShellsCleaned:true});
 }
 revision=1;const closed=await browser.newContext();let launch=await closed.newPage();await launch.goto(base);await launch.evaluate(async()=>{await navigator.serviceWorker.register('/sw.js');await navigator.serviceWorker.ready;});await launch.waitForFunction(()=>!!navigator.serviceWorker.controller);const beforeClose=await entry(launch);await launch.close();revision=2;launch=await closed.newPage();await launch.goto(base);await launch.waitForFunction(old=>document.querySelector('script[type="module"][src]').src!==old,beforeClose,{timeout:30000});await closed.close();checks.push({updateAfterAllPagesClosed:true});
 revision=1;const resumed=await browser.newContext();const background=await resumed.newPage();await background.goto(base);await background.evaluate(async()=>{await navigator.serviceWorker.register('/sw.js');await navigator.serviceWorker.ready;});await background.waitForFunction(()=>!!navigator.serviceWorker.controller);const oldBackground=await entry(background);
 await background.evaluate(()=>{Object.defineProperty(document,'visibilityState',{configurable:true,get:()=>window.__qaVisible?'visible':'hidden'});document.dispatchEvent(new Event('visibilitychange'));});revision=2;await background.evaluate(async()=>{await (await navigator.serviceWorker.ready).update();});await background.waitForTimeout(3000);assert.equal(await entry(background),oldBackground);
 await background.evaluate(()=>{window.__qaVisible=true;document.dispatchEvent(new Event('visibilitychange'));});await background.waitForFunction(old=>document.querySelector('script[type="module"][src]').src!==old,oldBackground,{timeout:30000});await resumed.close();checks.push({simulatedBackgroundDeferredUntilVisibilityReturn:true});
 fs.writeFileSync(`${qa}/results.json`,JSON.stringify({success:true,checks},null,2));console.log(JSON.stringify(checks));
}catch(e){fs.writeFileSync(`${qa}/results.json`,JSON.stringify({success:false,checks,error:e.stack},null,2));throw e;}finally{await browser.close();await new Promise(r=>server.close(r));}
