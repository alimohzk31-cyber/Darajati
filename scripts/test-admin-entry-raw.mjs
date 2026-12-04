import fs from 'node:fs';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {start,server} from './test-installation.mjs';

const published=process.argv.includes('--public');
const base=published?'https://darajati.up.railway.app':'http://localhost:3010';
const cases=[
 ['literal typing','alimohr$$','typing'],
 ['literal paste','alimohr$$','paste'],
 ['internal RTL mark','alimohr\u200f$$','paste'],
 ['RTL isolate','\u2067alimohr$$\u2069','paste'],
 ['fullwidth dollars','alimohr＄＄','paste'],
];
if(!published)await start();
const browser=await chromium.launch({channel:'chrome',headless:true});
const results=[];
try{
 for(const mobile of [false,true]){
  const context=await browser.newContext({viewport:{width:mobile?390:1280,height:900},isMobile:mobile,hasTouch:mobile,permissions:['clipboard-read','clipboard-write']});
  const page=await context.newPage();let sessionChecks=0;const searches=[];
  page.on('request',r=>{
   if(r.url().includes('/api/admin/auth-status'))sessionChecks++;
   if(r.url().includes('/api/search'))searches.push(decodeURIComponent(r.url()));
  });
  if(!published)await context.route('**/api/admin/auth-status',r=>r.fulfill({json:{authenticated:false,username:null,csrfToken:null}}));
  await page.goto(base);
  await page.getByRole('searchbox').first().waitFor();
  await page.evaluate(async()=>{await navigator.serviceWorker.register('/sw.js',{scope:'/',updateViaCache:'none'});await navigator.serviceWorker.ready;});
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  await page.reload();
  const input=page.getByRole('searchbox').first();
  await input.fill('normal search');
  assert.equal(await page.getByRole('button',{name:'مسح البحث',exact:true}).count(),1);
  assert.ok(await page.evaluate(()=>{
   const walk=rules=>Array.from(rules).some(r=>r.selectorText?.includes('search-cancel-button')&&r.style?.display==='none'||r.cssRules&&walk(r.cssRules));
   return Array.from(document.styleSheets).some(sheet=>{try{return walk(sheet.cssRules);}catch{return false;}});
  }));
  await page.screenshot({path:'.test-production/admin-search-clear-'+mobile+'.png'});
  await input.fill('');
  async function expectSecureEntry(value,method){
   const before=sessionChecks;
   if(method==='typing')await input.pressSequentially(value,{delay:90});
   else{await page.evaluate(value=>navigator.clipboard.writeText(value),value);await input.focus();await input.press('Control+V');}
   const field=page.locator('input[type=password]');
   await field.waitFor();
   await page.waitForFunction(()=>!document.querySelector('input[type=password]')?.disabled);
   assert.equal(await input.inputValue(),'');
   assert.equal(sessionChecks,before+1);
   await page.keyboard.press('Escape');
   assert.equal(await field.count(),0);
  }
  for(const [name,value,method] of cases){
   await expectSecureEntry(value,method);
   results.push({mobileViewport:mobile,case:name,method,workerControlled:true});
   console.log('PASS '+JSON.stringify(results.at(-1)));
  }
  if(published){
   await page.getByRole('button',{name:'الأقسام',exact:true}).click();
   await page.getByRole('region',{name:'أقسام دراجتي'}).getByRole('button').first().click();
   await expectSecureEntry('\u061calimohr$$','paste');
   console.log('PASS category search raw entry '+mobile);
  }
  assert.ok(searches.every(s=>!s.includes('alimohr$$')&&!s.includes('＄＄')&&!s.includes('\u200f')&&!s.includes('\u2067')));
  const storage=await page.evaluate(()=>JSON.stringify([Object.entries(localStorage),Object.entries(sessionStorage)]));
  assert.ok(!storage.includes('alimohr$$'));
  assert.ok(await page.evaluate(async()=>{
   for(const name of await caches.keys())for(const r of await(await caches.open(name)).keys())if(r.url.includes('/api/admin/'))return false;
   return true;
  }));
  await context.close();
 }
 fs.writeFileSync('.test-production/admin-raw-'+(published?'published':'local')+'.json',JSON.stringify({base,results},null,2));
}finally{await browser.close();if(!published)await new Promise(resolve=>server.close(resolve));}
