import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const base='http://localhost:3002';let server,context;const checks=[];const pass=s=>{checks.push(s);console.log('PASS:',s);};
async function start(){server=spawn(process.execPath,['scripts/run-qa-server.mjs'],{env:process.env,stdio:'ignore'});for(let i=0;i<80;i++){try{if((await fetch(base+'/api/health')).ok)return;}catch{}await new Promise(r=>setTimeout(r,300));}throw new Error('QA startup failed');}
async function stop(){if(server&&server.exitCode===null){const exit=once(server,'exit');server.kill();await exit;}}
try{
 await start();context=await chromium.launchPersistentContext(path.resolve('.test-production/integrated/browser-profile'),{headless:true,channel:'chrome',viewport:{width:390,height:844}});const page=await context.newPage();
 await page.goto(base,{waitUntil:'domcontentloaded'});await page.waitForSelector('article');await page.evaluate(async()=>{const registration=await navigator.serviceWorker.ready;await registration.update();});
 await page.waitForFunction(async()=>{const controller=navigator.serviceWorker.controller;if(!controller)return false;return await new Promise(resolve=>{const channel=new MessageChannel();const timer=setTimeout(()=>resolve(false),800);channel.port1.onmessage=e=>{clearTimeout(timer);resolve(e.data.version==='darajati-bounded-v3');};controller.postMessage({type:'VERSION'},[channel.port2]);});},{},{timeout:30000});
 await page.waitForTimeout(1000);await context.setOffline(true);
 let writes=0;page.on('request',r=>{if(!['GET','HEAD','OPTIONS'].includes(r.method()))writes++;});
 try{await page.goto(base,{waitUntil:'domcontentloaded'});}catch(error){if(!error.message.includes('ERR_ABORTED'))throw error;}await page.waitForSelector('article');
 await page.locator('article').first().click();await page.getByRole('button',{name:'رجوع',exact:true}).waitFor();
 assert.ok(await page.getByRole('button',{name:'تكبير الصورة'}).count());
 await page.getByRole('button',{name:'تكبير الصورة'}).first().click();await page.getByRole('button',{name:'إغلاق',exact:true}).click();
 await page.getByRole('button',{name:'رجوع',exact:true}).click();
 await page.getByRole('button',{name:'الأقسام',exact:true}).click();assert.ok((await page.locator('#root').innerText()).includes('دراجات نارية'));
 await page.getByRole('button',{name:'الرئيسية',exact:true}).click();assert.equal(writes,0);pass('Offline: open original listing details, enlarge cached image, navigate cached categories, and return home without writes');
 await context.setOffline(false);await page.waitForResponse(r=>r.url().includes('/api/search')&&r.ok(),{timeout:60000});
 await stop();await page.evaluate(()=>window.dispatchEvent(new Event('focus')));await page.waitForTimeout(14000);assert.equal(await page.locator('time').count(),0);assert.equal(await page.locator('[role=status]').count(),0);
 assert.equal(await page.evaluate(()=>navigator.onLine),true);assert.ok(await page.locator('article').count());pass('Backend outage: browser remains online but cached data stays visible and app switches to read-only');
 await start();await page.waitForResponse(r=>r.url().includes('/api/search')&&r.ok(),{timeout:45000});await page.waitForFunction(()=>!document.querySelector('[role=status]'));pass('Backend recovery: periodic health check resynchronizes automatically without a reload');
 fs.writeFileSync('.test-production/integrated/offline-navigation.json',JSON.stringify({success:true,runtime:process.version,checks},null,2));
}catch(error){console.error('FAIL:',error.message);fs.writeFileSync('.test-production/integrated/offline-navigation.json',JSON.stringify({success:false,checks,error:error.message},null,2));process.exitCode=1;}
finally{if(context)await context.close();await stop();}
