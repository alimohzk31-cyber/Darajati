import fs from 'node:fs';
import {chromium} from 'playwright';
const base=process.env.TEST_BASE_URL||'https://darajati.up.railway.app';
const label=process.argv[2]||'before';
const report={base,label,at:new Date().toISOString(),profiles:[]};
const browser=await chromium.launch({channel:'chrome',headless:true});
try {
 for(const [name,kbps,latency] of [['weak-3g',750,400],['weak-4g',1600,150]]){
  const context=await browser.newContext({viewport:{width:393,height:851},isMobile:true,hasTouch:true});
  const page=await context.newPage();const cdp=await context.newCDPSession(page);
  await cdp.send('Network.enable');await cdp.send('Network.emulateNetworkConditions',{offline:false,latency,downloadThroughput:kbps*1024/8,uploadThroughput:256*1024/8,connectionType:name==='weak-3g'?'cellular3g':'cellular4g'});
  const row={name,kbps,latency,errors:[],requests:0};page.on('pageerror',e=>row.errors.push(e.message));page.on('request',()=>row.requests++);
  let t=Date.now();await page.goto(base,{waitUntil:'domcontentloaded',timeout:120000});await page.waitForSelector('article',{timeout:120000});row.coldHomeMs=Date.now()-t;
  await page.locator('article img').first().waitFor({timeout:60000});await page.waitForFunction(()=>{const i=document.querySelector('article img');return i?.complete&&i.naturalWidth>0},{},{timeout:120000});row.firstCardImageMs=Date.now()-t;
  await page.waitForTimeout(3000);t=Date.now();await page.reload({waitUntil:'commit',timeout:120000});await page.waitForSelector('article',{timeout:120000});row.savedHomeMs=Date.now()-t;
  t=Date.now();await page.locator('article').first().click();await page.waitForSelector('button[aria-label="تكبير الصورة"]',{timeout:120000});row.detailMs=Date.now()-t;
  await page.waitForTimeout(3000);row.imageElements=await page.locator('img').evaluateAll(imgs=>imgs.map(i=>({url:i.currentSrc,loaded:i.complete&&i.naturalWidth>0})));
  await page.evaluate(async()=>{await navigator.serviceWorker.ready;});
  if(!await page.evaluate(()=>!!navigator.serviceWorker.controller))await page.reload({waitUntil:'domcontentloaded',timeout:120000});
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller,{},{timeout:60000});
  await page.waitForTimeout(1500);
  await page.goto(base,{waitUntil:'domcontentloaded',timeout:120000});await page.waitForSelector('article');
  t=Date.now();await page.reload({waitUntil:'commit',timeout:120000});await page.waitForSelector('article');row.readySavedHomeMs=Date.now()-t;
  row.resources=await page.evaluate(()=>performance.getEntriesByType('resource').map(r=>({name:new URL(r.name).pathname,duration:Math.round(r.duration),transferSize:r.transferSize})).sort((a,b)=>b.duration-a.duration).slice(0,12));
  report.profiles.push(row);console.log(JSON.stringify(row));await context.close();
 }
} finally {await browser.close();fs.mkdirSync('.test-production',{recursive:true});fs.writeFileSync(`.test-production/performance-${label}.json`,JSON.stringify(report,null,2));}
