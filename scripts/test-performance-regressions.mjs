import assert from 'node:assert/strict';
import fs from 'node:fs';
import {chromium} from 'playwright';
const base=process.env.TEST_BASE_URL||'https://darajati.up.railway.app';
const report={base,checks:[],errors:[]};const pass=name=>{report.checks.push(name);console.log('PASS: '+name);};
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
 const page=await browser.newPage({viewport:{width:393,height:851},isMobile:true,hasTouch:true});page.on('pageerror',e=>report.errors.push(e.message));
 await page.goto(base,{waitUntil:'domcontentloaded'});await page.waitForSelector('article');
 const listings=await(await page.request.get(base+'/api/search')).json();
 const categories=await(await page.request.get(base+'/api/categories')).json();
 for(const item of listings.items){for(const image of item.images){const original=await page.request.get(base+image.url);assert.ok(original.ok());const preview=await page.request.get(base+image.url+'?w=480');assert.ok(preview.ok());assert.match(preview.headers()['content-type'],/image\/webp/);assert.ok((await preview.body()).length<(await original.body()).length);}}
 pass('Every public listing image exists; WebP thumbnails decode and are smaller than originals');
 await page.evaluate(async()=>{await navigator.serviceWorker.ready;});await page.waitForTimeout(1500);
 let detailRequests=0;page.on('request',r=>{if(/\/api\/listings\/\d+(?:\?|$)/.test(r.url()))detailRequests++;});
 await page.locator('article').first().click();await page.getByRole('button',{name:'رجوع',exact:true}).waitFor();
 const count=listings.items[0].images.length;
 await page.waitForFunction(count=>[...document.querySelectorAll('img')].filter(i=>i.alt.includes(' - صورة ')).filter(i=>i.complete&&i.naturalWidth>0).length===count,count,{timeout:60000});
 await page.waitForTimeout(1200);assert.ok(detailRequests<=2,`Detail request loop: ${detailRequests}`);
 pass(`Gallery loaded all ${count} originals through derived previews; detail requests bounded (${detailRequests})`);
 await page.getByRole('button',{name:'تكبير الصورة'}).first().click();await page.locator('[role=dialog] img').waitFor();await page.keyboard.press('ArrowLeft');await page.keyboard.press('Escape');assert.equal(await page.locator('[role=dialog]').count(),0);
 pass('Image lightbox opens, navigates by keyboard and closes');
 await page.getByRole('button',{name:'رجوع',exact:true}).click();await page.getByRole('button',{name:'الأقسام',exact:true}).click();assert.equal(await page.locator('section[aria-label="أقسام دراجتي"] button').count(),categories.length);
 await page.locator('section[aria-label="أقسام دراجتي"] button').first().click();
 await page.evaluate(()=>window.dispatchEvent(new Event('darajati-native-back',{cancelable:true})));
 await page.locator('section[aria-label="أقسام دراجتي"]').waitFor();
 await page.getByRole('button',{name:'الرئيسية',exact:true}).click();await page.waitForSelector('article');
 pass('Category navigation and return to home work');
 const search=page.locator('input[placeholder*="ابحث"]').first();await search.fill(listings.items[0].brand||listings.items[0].title.split(' ')[0]);await page.waitForTimeout(1500);await search.fill('');
 pass('Search remains interactive');
 await page.waitForTimeout(4000);
 const cover=(listings.items[0].images.find(i=>i.isCover)||listings.items[0].images[0]).url;
 await page.evaluate(async value=>{
  const cache=await caches.open('darajati-public-media-v2');
  const url=new URL(value,location.origin);url.searchParams.set('w','480');
  if(!await cache.match(url.href))throw Error('Card preview must be saved before offline test');
  for(const request of await cache.keys()){const saved=new URL(request.url);if(saved.pathname===url.pathname&&saved.searchParams.get('w')!=='480')await cache.delete(request);}
 },cover);
 await page.context().setOffline(true);await page.reload({waitUntil:'domcontentloaded'});await page.waitForSelector('article');await page.locator('article').first().click();await page.getByRole('button',{name:'رجوع',exact:true}).waitFor();
 await page.waitForFunction(value=>[...document.images].some(i=>new URL(i.src).pathname===new URL(value,location.origin).pathname&&i.src.includes('w=960')&&i.complete&&i.naturalWidth>0),cover,{timeout:15000});
 pass('Offline gallery renders the saved card preview when the larger variant is absent');
 await page.waitForFunction(()=>[...document.querySelectorAll('img')].some(i=>i.complete&&i.naturalWidth>0),{},{timeout:10000});
 pass('Saved home, listing detail and images survive a fully offline reload');
 assert.deepEqual(report.errors,[]);report.success=true;
}catch(e){report.success=false;report.error=e.message;console.error('FAIL: '+e.message);process.exitCode=1;}finally{await browser.close();fs.mkdirSync('.test-production',{recursive:true});fs.writeFileSync('.test-production/performance-regressions.json',JSON.stringify(report,null,2));}
