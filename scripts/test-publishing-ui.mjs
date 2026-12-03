import fs from 'node:fs';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import {chromium} from 'playwright';
import {setup,restore,apiFor,call,cleanup,base} from './test-admin-inline.mjs';
import {MAINTENANCE_SERVICES} from '../shared/maintenance.ts';
const fixture={items:[],keys:new Set()};const checks=[];
const pass=name=>{checks.push(name);console.log('PASS: '+name);};
let browser,context,api,success=false;
try{
 await setup();browser=await chromium.launch({channel:'chrome',headless:true});context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});api=await apiFor(context.request);
 const categories=await call(api,'get','/api/categories');const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(base);await page.getByRole('button',{name:'إضافة دراجة',exact:true}).click();await page.locator('#add-price').waitFor();
 assert.ok(await page.getByText('0/3',{exact:true}).isVisible());
 for(const price of ['10','60','100']){await page.locator('#add-price').fill(price);assert.equal(await page.locator('#add-price').inputValue(),price);}
 await page.locator('#add-price').fill('60');
 await page.locator('#add-gov').selectOption({label:'بغداد'});await page.locator('#add-title').fill('QA-UI-'+Date.now());await page.locator('#add-category').selectOption(String(categories.find(c=>c.slug==='bicycles').id));await page.locator('#add-year').fill('2025');await page.locator('#add-phone').fill('07701234567');await page.locator('#add-description').fill('إعلان اختبار واجهة معزول لحفظ البيانات والصور');
 const bytes=await sharp({create:{width:3200,height:2400,channels:3,background:'#3685a9'}}).png().toBuffer();
 let failed=false;await page.route('**/api/upload/images',async route=>{if(!failed){failed=true;return route.abort('failed');}await route.continue();});
 await page.locator('input[type=file]').setInputFiles(Array.from({length:4},(_,i)=>({name:`qa-${i}.png`,mimeType:'image/png',buffer:bytes})));
 await page.getByRole('button',{name:'إعادة رفع الصور المختارة'}).waitFor();assert.equal(await page.getByAltText('معاينة الصورة المختارة').count(),3);assert.equal(await page.locator('#add-price').inputValue(),'60');pass('Three-image cap, immediate previews and selected files survive upload failure');
 const uploadResponse=page.waitForResponse(r=>r.url().endsWith('/api/upload/images')&&r.status()===200);
 await page.getByRole('button',{name:'إعادة رفع الصور المختارة'}).click();const uploaded=await(await uploadResponse).json();uploaded.urls.forEach(u=>fixture.keys.add(u.slice(1)));assert.equal(uploaded.urls.length,3);
 await page.getByRole('button',{name:'نشر الدراجة',exact:true}).waitFor({state:'visible'});await page.waitForFunction(()=>!document.querySelector('button[type=submit]')?.disabled);
 let creates=0;let posted;page.on('request',r=>{if(r.method()==='POST'&&new URL(r.url()).pathname==='/api/listings'){creates++;posted=r.postDataJSON();}});
 await page.route('**/api/listings',route=>route.abort('failed'),{times:1});await page.getByRole('button',{name:'نشر الدراجة',exact:true}).click();await page.waitForFunction(()=>!document.querySelector('button[type=submit]')?.disabled);assert.equal(await page.locator('#add-price').inputValue(),'60');
 await context.setOffline(true);await page.waitForTimeout(300);assert.ok(await page.getByRole('button',{name:'نشر الدراجة',exact:true}).isDisabled());await context.setOffline(false);await page.waitForTimeout(1500);assert.equal(creates,1);pass('Failed publication retains the draft; reconnect does not replay it');
 const response=page.waitForResponse(r=>r.url().endsWith('/api/listings'));
 await page.waitForFunction(()=>!document.querySelector('button[type=submit]')?.disabled);
 await page.getByRole('button',{name:'نشر الدراجة',exact:true}).evaluate(button=>{button.click();button.click();button.click();});
 const saved=await response;assert.equal(saved.status(),201);const created=await saved.json();fixture.items.push(created.listing);assert.equal(created.listing.price_iqd,60000);assert.equal(posted.price_iqd,60000);assert.equal(creates,2);await page.getByText('منشورك قيد المراجعة',{exact:true}).waitFor();pass('60 is stored as 60000 IQD; repeated clicks create one record; success follows committed response');
 const original=await context.request.get(base+uploaded.urls[0]);const metadata=await sharp(await original.body()).metadata();assert.ok(metadata.width<=1600&&metadata.height<=1600);pass('Worker-compressed image reaches permanent storage and decodes at bounded dimensions');
 assert.deepEqual(errors,[]);await page.screenshot({path:'.test-production/publishing-success.png'});
 const upload=await call(api,'post','/api/upload/images',{multipart:{images:{name:'service.png',mimeType:'image/png',buffer:bytes}}});upload.urls.forEach(u=>fixture.keys.add(u.slice(1)));
 const data={title:'QA-SERVICE-'+Date.now(),category_id:categories.find(c=>c.slug==='maintenance').id,governorate:'بغداد',area:'اختبار',condition:'used',price_iqd:100000,phone:'07701234567',description:'خدمة اختبار معزولة لقياس الموافقة والحذف',service_details:{service_type:MAINTENANCE_SERVICES[0],workshop_address:'عنوان ورشة اختبار',working_hours:''},images:upload.urls.map(url=>({url,isCover:true}))};
 const service=await call(api,'post','/api/listings',{data},201);fixture.items.push(service.listing);assert.equal(service.listing.price_iqd,100000);
 const approved=await call(api,'patch',`/api/listings/${service.listing.id}/status`,{data:{status:'approved'}});assert.equal(approved.listing.status,'approved');
 await call(api,'post','/api/listings',{data:{...data,title:'QA-TOO-MANY',images:Array(4).fill(data.images[0])}},400);
 pass('Service creation and approval preserve 100000 IQD; server rejects more than three images');
 success=true;
}finally{
 if(api)await cleanup(api,fixture);if(context)await context.close();if(browser)await browser.close();await restore();fs.writeFileSync('.test-production/publishing-ui.json',JSON.stringify({success,checks},null,2));
}
