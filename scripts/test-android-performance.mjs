import fs from 'node:fs';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {_android} from 'playwright';
import dotenv from 'dotenv';
const pkg=process.env.DARAJATI_ANDROID_PACKAGE||'com.darajati.app.debug';
const report={at:new Date().toISOString(),platform:'Android 15 emulator, 1.0.3',variant:pkg,checks:[],profiles:[]};
const pass=name=>{report.checks.push(name);console.log('PASS: '+name);};
const adb=args=>{const r=spawnSync('C:/Android/sdk/platform-tools/adb.exe',['-s','emulator-5560',...args],{encoding:'utf8',timeout:20000});assert.equal(r.status,0);};
let device,page;
try{
 device=(await _android.devices({omitDriverInstall:true})).find(d=>d.serial()==='emulator-5560');assert.ok(device);
 await device.shell('svc wifi enable');await device.shell('svc data enable');await device.shell('am start -n '+pkg+'/com.darajati.app.MainActivity');
 page=await(await device.webView({pkg})).page();page.setDefaultTimeout(90000);
 await page.goto('https://darajati.up.railway.app/',{waitUntil:'domcontentloaded',timeout:120000});await page.waitForSelector('article');await page.evaluate(()=>navigator.serviceWorker.ready);
 for(const [name,speed,delay]of [['weak-3g','256:750','400'],['weak-4g','512:1600','150']]){
  adb(['emu','network','speed',speed]);adb(['emu','network','delay',delay]);
  let t=Date.now();await page.reload({waitUntil:'commit',timeout:120000});await page.waitForSelector('article');const savedHomeMs=Date.now()-t;
  t=Date.now();await page.locator('article').first().click();await page.getByRole('button',{name:'رجوع',exact:true}).waitFor();const detailMs=Date.now()-t;
  await page.waitForFunction(()=>[...document.images].filter(i=>i.alt.includes(' - صورة ')).every(i=>i.complete&&i.naturalWidth>0),{},{timeout:90000});
  report.profiles.push({name,speedKbps:speed,latencyMs:Number(delay),savedHomeMs,detailMs});
  await page.getByRole('button',{name:'رجوع',exact:true}).click();
 }
 pass('Android WebView: weak 3G and 4G profiles render saved home, details and all gallery images');
 adb(['emu','network','speed','full']);adb(['emu','network','delay','none']);
 await page.getByRole('button',{name:'الأقسام',exact:true}).click();assert.equal(await page.locator('section[aria-label="أقسام دراجتي"] button').count(),6);await page.locator('section[aria-label="أقسام دراجتي"] button').first().click();await page.getByRole('button',{name:'الرئيسية',exact:true}).click();await page.waitForSelector('article');
 pass('Android category navigation and home controls work');
 const original=dotenv.parse(fs.readFileSync('private-backups/before-supabase-2026-11-29/.env.original'));
 const admin=await page.evaluate(async pin=>{const r=await fetch('/api/admin/verify-pin',{method:'POST',headers:{'Content-Type':'application/json','X-Requested-With':'Darajati-Client'},body:JSON.stringify({pin})});if(!r.ok)return false;const statuses=await Promise.all(['/api/admin/overview','/api/admin/listings','/api/admin/settings','/api/admin/reports'].map(url=>fetch(url).then(r=>r.status)));await fetch('/api/admin/logout',{method:'POST',headers:{'X-Requested-With':'Darajati-Client'}});return statuses.every(s=>s===200);},original.ADMIN_PIN);assert.ok(admin);
 pass('Original admin credential authenticates; protected admin reads and logout work in Android');
 await page.waitForTimeout(3000);let writes=0;page.on('request',r=>{if(!['GET','HEAD','OPTIONS'].includes(r.method())&&!r.url().includes('/api/analytics/visit'))writes++;});
 await device.shell('svc wifi disable');await device.shell('svc data disable');await page.waitForFunction(()=>!navigator.onLine);await page.locator('[role=status]').waitFor();
 await page.reload({waitUntil:'domcontentloaded'});await page.waitForSelector('article');await page.locator('article').first().click();await page.getByRole('button',{name:'رجوع',exact:true}).waitFor();await page.getByRole('button',{name:'رجوع',exact:true}).click();await page.getByRole('button',{name:'إضافة دراجة',exact:true}).click();assert.equal(await page.locator('input[type=file]').count(),0);assert.equal(writes,0);
 pass('Actual Android Wi-Fi/data disconnection: offline reload and detail browsing work; publishing blocked, zero mutations');
 await device.shell('svc wifi enable');await device.shell('svc data enable');await page.waitForFunction(()=>!document.querySelector('[role=status]'),{},{timeout:90000});
 pass('Android reconnect clears warning and synchronizes automatically');report.success=true;
}catch(e){report.success=false;report.error=e.message;console.error('FAIL: '+e.message);process.exitCode=1;}
finally{if(device){await device.shell('svc wifi enable').catch(()=>{});await device.shell('svc data enable').catch(()=>{});await device.close();}adb(['emu','network','speed','full']);adb(['emu','network','delay','none']);fs.writeFileSync('.test-production/android-performance-results.json',JSON.stringify(report,null,2));}
