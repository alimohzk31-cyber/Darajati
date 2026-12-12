import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import {gzipSync} from 'node:zlib';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const base='http://localhost:3010';
let revision=1;
export function changeWorkerRevision(){revision++;}
export const server=http.createServer((req,res)=>{
 const url=new URL(req.url,base);
 if(url.pathname.startsWith('/api/')){
  res.setHeader('Content-Type','application/json');res.setHeader('X-Darajati-Live','1');res.setHeader('Cache-Control','no-store');
  if(url.pathname==='/api/health')return res.end('{"ok":true}');
  if(url.pathname==='/api/search')return res.end(JSON.stringify({items:[],total:0,page:1,pageSize:24,hasMore:false,near:[],chips:[],suggestions:[]}));
  return res.end('[]');
 }
 const file=path.resolve('dist','.'+(url.pathname==='/'?'/index.html':url.pathname));
 if(!file.startsWith(path.resolve('dist')+path.sep)||!fs.existsSync(file)){res.statusCode=404;return res.end();}
 const types={'.html':'text/html','.js':'application/javascript','.css':'text/css','.png':'image/png','.webp':'image/webp','.webmanifest':'application/manifest+json'};
 res.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream');res.setHeader('Cache-Control','no-cache');
 if(url.pathname==='/manifest.webmanifest'){const manifest=JSON.parse(fs.readFileSync(file));manifest.related_applications.find(a=>a.platform==='webapp').id=base+'/';return res.end(JSON.stringify(manifest));} // Map only the deployment origin for local installation tests.
 const bytes=fs.readFileSync(file);const body=url.pathname==='/sw.js'?Buffer.concat([bytes,Buffer.from(`\n// installation-update-test-${revision}\n`)]):bytes;
 if(/gzip/.test(req.headers['accept-encoding']||'')&&/\.(js|css|html)$/.test(file)){res.setHeader('Content-Encoding','gzip');res.setHeader('Vary','Accept-Encoding');return res.end(gzipSync(body));} // Match production Express compression for bandwidth tests.
 res.end(body);
});
// No Supabase connection, authentication or production mutations in this suite.
export async function start(){await new Promise(resolve=>server.listen(3010,'0.0.0.0',resolve));}
async function run(){
 await start();const browser=await chromium.launch({channel:'chrome',headless:true});const checks=[];
 const pass=name=>{checks.push(name);console.log('PASS: '+name);};
 const button=page=>page.getByRole('button',{name:'تثبيت التطبيق',exact:true});
 async function context({mode='',ua,apps=[]}={}){
  const context=await browser.newContext({...(ua?{userAgent:ua}:{}),serviceWorkers:'block'});
  await context.addInitScript(({mode,apps})=>{
   window.__apps=apps;window.__mode=mode;window.__media=new Map();window.__prompts=0;
   const original=matchMedia.bind(window);window.matchMedia=query=>{if(!query.includes('display-mode'))return original(query);if(!window.__media.has(query)){const m=new EventTarget();Object.defineProperty(m,'matches',{get:()=>query===`(display-mode: ${window.__mode})`});window.__media.set(query,m);}return window.__media.get(query);};
   Object.defineProperty(navigator,'getInstalledRelatedApps',{value:async()=>window.__apps,configurable:true});
   window.__prompt=outcome=>{const e=new Event('beforeinstallprompt',{cancelable:true});e.prompt=async()=>{window.__prompts++;};e.userChoice=Promise.resolve({outcome,platform:'web'});dispatchEvent(e);};
  },{mode,apps});return context;
 }
 try{
  const manifest=JSON.parse(fs.readFileSync('dist/manifest.webmanifest'));
  for(const key of ['id','scope','start_url'])assert.equal(manifest[key],'/');
  assert.equal(manifest.prefer_related_applications,false);assert.ok(manifest.related_applications.some(a=>a.platform==='webapp'&&a.id==='https://darajati.up.railway.app/'));assert.ok(manifest.related_applications.some(a=>a.id==='com.darajati.app'));
  pass('Manifest identity, scope and launch URL stay stable; PWA and original Android package are declared');
  for(const mode of ['standalone','fullscreen','minimal-ui','window-controls-overlay']){
   const c=await context({mode});const p=await c.newPage();await p.goto(base);await p.evaluate(()=>window.__prompt('accepted'));await p.waitForTimeout(100);assert.equal(await button(p).count(),0);
   await p.evaluate(()=>{window.__mode='';window.__media.forEach(m=>m.dispatchEvent(new Event('change')));});await p.waitForTimeout(100);assert.equal(await button(p).count(),0);await c.close();
  }pass('Every installed display mode stays hidden even after a transient display-mode change');
  for(const [ua,shouldHide] of [['Mozilla/5.0 (Linux; Android 15; wv) Chrome/124.0 Mobile Safari/537.36',false],['Mozilla/5.0 Android DarajatiAndroid/1.0.7',true]]){
   const c=await context({ua});const p=await c.newPage();await p.goto(base);await p.evaluate(()=>{window.__prompt('accepted');window.__media.forEach(m=>m.dispatchEvent(new Event('change')));});await p.waitForTimeout(100);assert.equal(await button(p).count(),shouldHide?0:1);await c.close();
  }pass('Generic Android WebViews retain the install action; only the explicit native Darajati app suppresses duplicates');
  {
   for(const ua of ['Mozilla/5.0 (Linux; Android 14; Pixel 7 Build/UP1A; wv) AppleWebKit/537.36 Version/4.0 Chrome/124.0 Mobile Safari/537.36 FBAN/FB4A','Mozilla/5.0 (Linux; Android 14; Pixel 7 Build/UP1A; wv) AppleWebKit/537.36 Version/4.0 Chrome/124.0 Mobile Safari/537.36 Instagram 350.0.0','Mozilla/5.0 (Linux; Android 14; Pixel 7 Build/UP1A) AppleWebKit/537.36 Chrome/124.0.0.0 Mobile Safari/537.36']){
    const c=await context({ua});const p=await c.newPage();await p.goto(base);await button(p).click();await p.getByRole('dialog').waitFor({timeout:5000});await p.getByRole('button',{name:'فتح Chrome',exact:true}).waitFor();assert.equal(await p.getByRole('button',{name:/نسخ الرابط|نسخ رابط التطبيق/}).count(),0);await c.close();
   }
  }pass('Facebook and Instagram Android WebViews fall back to a direct Open Chrome action with no copy-link option when external launch is blocked');
  {
   const ua='Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 350.0.0';
   const c=await context({ua});const p=await c.newPage();await p.goto(base);await button(p).click();await p.getByRole('dialog').waitFor({timeout:5000});await p.getByRole('button',{name:'محاولة فتح Chrome',exact:true}).waitFor();await p.getByText(/فتح في Safari/).waitFor();assert.equal(await p.getByRole('button',{name:/نسخ الرابط|نسخ رابط التطبيق/}).count(),0);await c.close();
  }pass('iOS Instagram attempts Chrome and presents the native Safari/Add to Home Screen route without a copy-link step');
  {
   const ua='Mozilla/5.0 (Linux; Android 14; Pixel 7 Build/UP1A) AppleWebKit/537.36 Chrome/124.0 Mobile Safari/537.36 FBAN/FB4A';
   const c=await context({ua});const p=await c.newPage();await p.goto(base);await p.evaluate(()=>window.__prompt('accepted'));await button(p).click();assert.equal(await p.evaluate(()=>window.__prompts),1);assert.equal(await p.getByRole('dialog').count(),0);await c.close();
  }pass('When a native beforeinstallprompt is available inside a Facebook Android context, the click invokes it immediately without opening guidance');
  for(const apps of [[{platform:'play',id:'com.darajati.app'}],[{platform:'webapp',id:base+'/'}]]){
   const c=await context({apps});const p=await c.newPage();await p.goto(base);await p.evaluate(()=>window.__prompt('accepted'));await p.waitForTimeout(150);assert.equal(await button(p).count(),0);await c.close();
  }pass('Verified related APK/PWA prevents duplicate browser installation, including asynchronous event races');
  {
   const c=await context();let p=await c.newPage();await p.goto(base);await p.evaluate(()=>window.__prompt('accepted'));await button(p).click();assert.equal(await p.evaluate(()=>window.__prompts),1);assert.equal(await button(p).count(),0);
   await p.evaluate(()=>dispatchEvent(new Event('appinstalled')));await p.close();p=await c.newPage();await p.goto(base);await p.waitForTimeout(100);assert.equal(await button(p).count(),0);
   await p.evaluate(()=>{localStorage.setItem('darajati-install-dismissed-until-v1',String(Date.now()+7*86400000));window.__prompt('accepted');});await button(p).click();await p.waitForTimeout(100);assert.equal(await button(p).count(),0);assert.ok(await p.evaluate(()=>Number(localStorage.getItem('darajati-install-dismissed-until-v1'))>Date.now()));await c.close();
  }pass('Accepted install is single-use; confirmation survives reopen; stale dismissal cooldown does not suppress a fresh native event');
  {
   const c=await context({apps:[{platform:'play',id:'another.app'}]});const p=await c.newPage();await p.goto(base);await p.evaluate(()=>window.__prompt('accepted'));await button(p).waitFor();await c.close();
  }pass('Unrelated installed apps do not suppress a legitimate install button');
  // Use the real worker and update lifecycle, with no forced document reload.
  {
   const c=await browser.newContext();let p=await c.newPage();await p.goto(base);await p.evaluate(()=>navigator.serviceWorker.register('/sw.js',{scope:'/',updateViaCache:'none'}));await p.waitForFunction(()=>!!navigator.serviceWorker.controller);
   await p.evaluate(()=>localStorage.setItem('install-test-preserved','yes'));let navigations=0;p.on('framenavigated',f=>{if(f===p.mainFrame())navigations++;});
   revision++;await p.evaluate(async()=>{const r=await navigator.serviceWorker.ready;await new Promise(async(resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Worker update timeout')),20000);navigator.serviceWorker.addEventListener('controllerchange',()=>{clearTimeout(timer);resolve();},{once:true});await r.update();});});assert.equal(navigations,0);assert.equal(await p.evaluate(()=>localStorage.getItem('install-test-preserved')),'yes');
   await p.close();p=await c.newPage();await c.setOffline(true);await p.goto(base);await p.waitForFunction(()=>!!document.querySelector('#root')?.textContent);assert.equal(await p.evaluate(()=>localStorage.getItem('install-test-preserved')),'yes');await c.close();
  }pass('Real Service Worker upgrade activates without interrupting the document; cold offline reopen preserves stored state');
  fs.writeFileSync('.test-production/installation-results.json',JSON.stringify({success:true,checks},null,2));
 }catch(error){fs.writeFileSync('.test-production/installation-results.json',JSON.stringify({success:false,checks,error:error.stack},null,2));throw error;}
 finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
}
if(process.argv.includes('--serve')){await start();console.log('Isolated static installation test server: '+base);}
else if(process.argv.includes('--test'))await run();
