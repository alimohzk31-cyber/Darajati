import {qaDatabaseSsl} from './qa-database.mjs';
import 'dotenv/config';
import fs from 'node:fs';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import pg from 'pg';
import sharp from 'sharp';
import {chromium,request} from 'playwright';
import {createClient} from '@supabase/supabase-js';

export const base='http://localhost:3002';
const stateFile='.test-production/admin-inline-qa-secret.json';
const reportFile='.test-production/admin-inline-browser-results.json';
const pool=()=>new pg.Pool({connectionString:process.env.DATABASE_URL,ssl:qaDatabaseSsl(),max:1});
export const image=async color=>sharp({create:{width:96,height:96,channels:3,background:color}}).jpeg({quality:85}).toBuffer();
export const video=()=>fs.readFileSync(process.env.TEST_VIDEO_FIXTURE||'.test-production/diagnostic-video.webm');
export async function setup(){
 if(fs.existsSync(stateFile))return;
 const db=pool();try{
  const old=(await db.query("SELECT value FROM darajati_qa_20261129.admin_settings WHERE key='admin_pin_hash'")).rows[0].value;
  const pin=crypto.randomBytes(24).toString('base64url')+'!a7';const salt=crypto.randomBytes(16).toString('hex');const hash=salt+':'+crypto.scryptSync(pin,salt,64).toString('hex');
  fs.writeFileSync(stateFile,JSON.stringify({pin,old,hash}),{mode:0o600});
  await db.query("UPDATE darajati_qa_20261129.admin_settings SET value=$1 WHERE key='admin_pin_hash'",[hash]);
 }finally{await db.end();}
 console.log('PASS: isolated QA authentication configured; production credentials unchanged');
}
export function qaPin(){return JSON.parse(fs.readFileSync(stateFile,'utf8')).pin;}
export async function apiFor(client){
 const api={client,csrf:''};const login=await call(api,'post','/api/admin/verify-pin',{data:{pin:qaPin()}},200);api.csrf=login.csrfToken;return api;
}
export async function call(api,method,path,options={},status=200){
 assert.ok(path.startsWith('/api/'));
 let response;
 try{response=await api.client[method](base+path,{...options,headers:{Origin:base,'X-Requested-With':'Darajati-Client','X-CSRF-Token':api.csrf,...options.headers},timeout:60000});}
 catch{throw Error(`${method} ${path}: QA network request did not complete; private headers suppressed`);}
 assert.equal(response.status(),status,`${method} ${path}: expected ${status}, got ${response.status()}`);
 return response.json();
}
export async function makeFixtures(api,count=6){
 const categories=(await call(api,'get','/api/categories')).filter(category=>category.slug!=='maintenance');const prefix='QA-INLINE-'+Date.now();const items=[],keys=new Set();
 const upload=await image('#237aca');
 try{for(let index=0;index<Math.min(count,categories.length);index++){
  const uploaded=await call(api,'post','/api/upload/images',{multipart:{images:{name:'qa.jpg',mimeType:'image/jpeg',buffer:upload}}});uploaded.urls.forEach(url=>keys.add(url.slice(1)));
  let videoUrl=null;
  if(index===0){const result=await call(api,'post','/api/upload/video',{multipart:{video:{name:'qa.webm',mimeType:'video/webm',buffer:video()}}});videoUrl=result.url;keys.add(result.url.slice(1));}
  const payload={title:prefix+' '+index,brand:'QA',category_id:categories[index].id,governorate:'بغداد',area:'اختبار',model_year:2025,engine_cc:125,motor_watts:null,condition:'used',price_iqd:50000,negotiable:true,phone:'07701234567',description:'وصف منشور اختبار معزول للتحقق من محرر الإدارة فقط',keywords:'qa',images:[{url:uploaded.urls[0],isCover:true}],video_url:videoUrl};
  const result=await call(api,'post','/api/listings',{data:payload},201);let listing=result.listing;
  const status=['approved','pending','sold','rejected','pending','pending'][index];
  if(status!=='pending')listing=(await call(api,'patch',`/api/listings/${listing.id}/status`,{data:{status}})).listing;
  items.push(listing);
 }}catch(error){await cleanup(api,{prefix,items,keys,categories});throw error;}
 return{prefix,items,keys,categories};
}
export async function cleanup(api,fixture){
 for(const item of fixture.items)await call(api,'delete',`/api/admin/listings/${item.id}`);
 const db=pool();try{
  await db.query('DELETE FROM darajati_qa_20261129.admin_notifications WHERE target_id=ANY($1::bigint[])',[fixture.items.map(i=>i.id)]);
  const names=[...fixture.keys].map(key=>key.split('/').at(-1));
  if(names.length)await db.query('DELETE FROM darajati_qa_20261129.media_assets WHERE filename=ANY($1::text[]) AND listing_id IS NULL',[names]);
 }finally{await db.end();}
 if(fixture.keys.size){const storage=createClient(process.env.SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}}).storage.from('darajati-qa-media');const{error}=await storage.remove([...fixture.keys]);if(error)throw Error('QA media cleanup failed');}
}
export async function restore(){
 if(!fs.existsSync(stateFile))return;
 const state=JSON.parse(fs.readFileSync(stateFile,'utf8'));const db=pool();try{await db.query("UPDATE darajati_qa_20261129.admin_settings SET value=$1 WHERE key='admin_pin_hash' AND value=$2",[state.old,state.hash]);}finally{await db.end();}
 fs.renameSync(stateFile,stateFile.replace('.json','-completed-'+Date.now()+'.json'));
 console.log('PASS: original QA authentication restored; no production data was written');
}
export async function selectSection(page,name){
 let button=page.getByRole('button',{name,exact:true}).last();
 const box=await button.boundingBox();
 if(!await button.isVisible()||!box||box.x<0||box.x>=await page.evaluate(()=>innerWidth))await page.getByRole('button',{name:'فتح القائمة الجانبية',exact:true}).click();
 await button.click();
}
export async function exercise(page,api,fixture,{native=false,allCategories=false,uiBase=base}={}){
 const checks=[];const pass=name=>{checks.push(name);console.log('PASS: '+name);};
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const responseTasks=[];
 page.on('response',response=>{if(/\/api\/(?:admin\/)?upload\/(?:images|video)$/.test(new URL(response.url()).pathname)&&response.ok())responseTasks.push(response.json().then(body=>{for(const url of body.urls||[body.url])if(url)fixture.keys.add(url.slice(1));}));});
 await page.goto(uiBase+'/admin',{waitUntil:'domcontentloaded'});await page.getByPlaceholder('البحث في الإدارة').waitFor();
 await selectSection(page,'المنشورات');
 const path=new URL(page.url()).pathname;assert.equal(path,'/admin');
 let navigations=0,mutations=0,adminListReads=0;
 page.on('framenavigated',frame=>{if(frame===page.mainFrame())navigations++;});
 page.on('request',r=>{const p=new URL(r.url()).pathname;if(r.method()==='PATCH'||r.method()==='POST'&&/\/upload\//.test(p))mutations++;if(r.method()==='GET'&&p==='/api/admin/listings')adminListReads++;});
 const item=fixture.items[0];const original={id:item.id,status:item.status,created_at:item.created_at,published_at:item.published_at};
 const open=async id=>{await page.locator(`[data-edit-listing="${id}"]`).first().click();const form=page.locator(`[data-admin-editor="${id}"]`);await form.getByRole('button',{name:'حفظ التعديلات',exact:true}).waitFor();await form.getByRole('button',{name:'حفظ التعديلات',exact:true}).isEnabled();await page.waitForFunction(id=>!document.querySelector(`[data-admin-editor="${id}"] button[type=submit]`)?.disabled,id);return form;};
 const setFiles=async (locator,files)=>{
  if(!native)return locator.setInputFiles(files);
  await locator.evaluate((input,files)=>{const transfer=new DataTransfer();for(const file of files)transfer.items.add(new File([new Uint8Array(file.bytes)],file.name,{type:file.mimeType}));input.files=transfer.files;input.dispatchEvent(new Event('change',{bubbles:true}));},files.map(f=>({name:f.name,mimeType:f.mimeType,bytes:[...f.buffer]})));
 };
 const save=async(form,id)=>{await form.getByRole('button',{name:'حفظ التعديلات',exact:true}).click();await form.waitFor({state:'detached',timeout:60000});assert.equal(new URL(page.url()).pathname,'/admin');return(await call(api,'get',`/api/admin/listings/${id}`)).listing;};
 let form=await open(item.id);assert.equal(await form.getByLabel('العنوان',{exact:true}).inputValue(),item.title);
 assert.equal(await form.locator('[data-editor-image]').count(),item.images.length);assert.equal(await form.locator('video').count(),1);
 const beforeCancel=mutations;await form.getByLabel('العنوان',{exact:true}).fill(fixture.prefix+' CANCELLED');await setFiles(form.getByLabel('إضافة صور',{exact:true}),[{name:'cancel.jpg',mimeType:'image/jpeg',buffer:await image('#aa1111')}]);await form.getByRole('button',{name:'إلغاء',exact:true}).click();assert.equal(mutations,beforeCancel);assert.equal((await call(api,'get',`/api/admin/listings/${item.id}`)).listing.title,item.title);
 pass('Cancel discards fields and selected files without uploads, writes or navigation');
 form=await open(item.id);
 await form.getByLabel('العنوان',{exact:true}).fill(fixture.prefix+' EDITED');await form.getByLabel('الوصف',{exact:true}).fill('وصف جديد تم حفظه داخل محرر الإدارة دون مغادرة اللوحة');await form.getByLabel('السعر — ألف دينار',{exact:true}).fill('65.432');await form.getByLabel('المحافظة',{exact:true}).selectOption('البصرة');await form.getByLabel('التصنيف',{exact:true}).selectOption(String(fixture.categories.filter(c=>c.slug!=='maintenance').at(-1).id));await form.getByLabel('المنطقة',{exact:true}).fill('منطقة الاختبار');await form.getByLabel('رقم التواصل',{exact:true}).fill('07801234567');await form.getByLabel('الماركة',{exact:true}).fill('QA UPDATED');await form.getByLabel('سنة الصنع',{exact:true}).fill('2024');await form.getByLabel('سعة المحرك CC',{exact:true}).fill('150');await form.getByLabel('قدرة المحرك بالواط',{exact:true}).fill('1000');await form.getByLabel('الكلمات الدلالية',{exact:true}).fill('qa edited');
 await setFiles(form.getByLabel('إضافة صور',{exact:true}),[{name:'add-a.jpg',mimeType:'image/jpeg',buffer:await image('#119933')},{name:'add-b.jpg',mimeType:'image/jpeg',buffer:await image('#9933aa')}]);
 await setFiles(form.getByLabel('استبدال الصورة 1',{exact:true}),[{name:'replace.jpg',mimeType:'image/jpeg',buffer:await image('#efaa11')}]);await form.getByRole('button',{name:'تقديم الصورة 3',exact:true}).click();await form.getByRole('button',{name:'حذف الصورة 3',exact:true}).click();
 await setFiles(form.getByLabel('إضافة أو استبدال الفيديو',{exact:true}),[{name:'new.webm',mimeType:'video/webm',buffer:video()}]);
 assert.equal(await page.locator('[data-admin-editor]').count(),1);
 await form.screenshot({path:`.test-production/admin-inline-editor-${native?'android':page.viewportSize()?.width||'device'}.png`});
 const listReads=adminListReads;const updated=await save(form,item.id);
 for(const key of Object.keys(original))assert.equal(updated[key],original[key],`Preserved ${key}`);
 assert.equal(updated.title,fixture.prefix+' EDITED');assert.equal(updated.category_id,fixture.categories.filter(c=>c.slug!=='maintenance').at(-1).id);assert.equal(updated.price_iqd,65432);assert.equal(updated.phone,'07801234567');assert.equal(updated.images.length,2);assert.ok(updated.images[0].isCover&&!updated.images[1].isCover);assert.ok(!updated.images.some(i=>i.url===item.images[0].url));assert.notEqual(updated.video_url,item.video_url);
 await page.locator(`[data-admin-listing="${item.id}"]`).first().getByText(updated.title,{exact:true}).waitFor();assert.equal(adminListReads,listReads);
 pass('All fields, image add/replace/order/remove and video replacement persist on the same record; card updates without reload');
 form=await open(item.id);await form.getByRole('button',{name:'حذف الفيديو',exact:true}).click();const removed=await save(form,item.id);assert.equal(removed.video_url,null);
 form=await open(item.id);await setFiles(form.getByLabel('إضافة أو استبدال الفيديو',{exact:true}),[{name:'again.webm',mimeType:'video/webm',buffer:video()}]);const added=await save(form,item.id);assert.ok(added.video_url);
 pass('Current video is loaded; video removal and addition both save inline');
 if(!native){
  form=await open(item.id);await form.getByLabel('العنوان',{exact:true}).fill(fixture.prefix+' RETRY');let injected=true,attempts=0;
  const pattern=`**/api/admin/listings/${item.id}`;await page.route(pattern,route=>{if(route.request().method()==='PATCH'){attempts++;if(injected)return route.fulfill({status:503,contentType:'application/json',body:'{"error":"QA injected outage"}'});}return route.continue();});
  await form.getByRole('button',{name:'حفظ التعديلات',exact:true}).click();await form.getByRole('alert').waitFor();await page.waitForTimeout(1000);assert.equal(attempts,1);assert.equal(new URL(page.url()).pathname,'/admin');assert.equal(await form.getByLabel('العنوان',{exact:true}).inputValue(),fixture.prefix+' RETRY');injected=false;await save(form,item.id);await page.unroute(pattern);
  pass('A failed save retains the editor and draft in /admin; retries require an explicit click');
 }
 if(allCategories){for(const row of fixture.items.slice(1)){const edit=await open(row.id);await edit.getByLabel('العنوان',{exact:true}).fill(row.title+' SAVED');const result=await save(edit,row.id);for(const key of ['id','status','created_at','published_at'])assert.equal(result[key],row[key]);}pass('The same inline workflow saves every category and preserves pending/approved/sold/rejected states');}
 await page.getByPlaceholder('البحث في الإدارة').fill(fixture.prefix);await page.locator('[data-edit-listing]').first().waitFor();await page.waitForTimeout(600);await page.locator(`[data-edit-listing="${item.id}"]`).first().click();assert.equal(await page.locator('[data-admin-editor]').count(),1);await page.locator('[data-admin-editor]').getByRole('button',{name:'إلغاء',exact:true}).click();
 pass('Search results open one editor on the selected card, without route-based inspection');
 assert.equal(navigations,0);assert.equal(new URL(page.url()).pathname,'/admin');assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert.deepEqual(errors,[]);
 await page.screenshot({path:`.test-production/admin-inline-${native?'android':page.viewportSize()?.width||'device'}.png`});
 await Promise.all(responseTasks);return checks;
}
async function browserTests(){
 await setup();const browser=await chromium.launch({channel:'chrome',headless:true});const report={checks:[],errors:[],success:false};
 try{for(const width of [1280,390]){
  const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block'});const api=await apiFor(context.request);const fixture=await makeFixtures(api,width===1280?6:1);
  try{const page=await context.newPage();page.setDefaultTimeout(60000);try{report.checks.push(...(await exercise(page,api,fixture,{allCategories:width===1280})).map(s=>`${width}px: ${s}`));}catch(error){await page.screenshot({path:`.test-production/admin-inline-failure-${width}.png`,fullPage:true});fs.writeFileSync(`.test-production/admin-inline-failure-${width}.txt`,error.stack+'\n'+await page.locator('#root').innerText());throw error;}}
  finally{await cleanup(api,fixture);await context.close();}
 }report.success=true;}catch(error){report.error=error.message;console.error('FAIL: '+error.message);process.exitCode=1;}
 finally{await browser.close();fs.writeFileSync(reportFile,JSON.stringify(report,null,2));}
}
if(process.argv.includes('--browser'))await browserTests();
if(process.argv.includes('--setup'))await setup();
if(process.argv.includes('--restore'))await restore();
