import fs from 'node:fs';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {entryCode} from '../shared/privateSearchEntry.ts';
import {start,server} from './test-installation.mjs';
const published=process.argv.includes('--public');const base=published?'https://darajati.up.railway.app':'http://localhost:3010';
if(!published)await start();
const browser=await chromium.launch({channel:'chrome',headless:true});
try{for(const authenticated of [false,true]){
 const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'}),page=await context.newPage();let checks=0,posts=0;const searches=[];
 await page.route('**/api/admin/**',async route=>{const url=route.request().url();if(url.endsWith('/auth-status')){checks++;return route.fulfill({json:{authenticated,username:authenticated?'admin':null,role:authenticated?'admin':null,csrfToken:authenticated?'qa-only':null}});}if(url.endsWith('/verify-pin'))posts++;return route.fulfill({json:{}});});
 page.on('request',r=>{if(r.url().includes('/api/search'))searches.push(decodeURIComponent(r.url()));});
 await page.goto(base);const input=page.getByRole('searchbox').first();await input.waitFor();
 const logo=page.getByRole('button',{name:'دراجتي',exact:true});await logo.click();await logo.click();await logo.click();assert.equal(checks,0);
 await input.fill('199'+String.fromCharCode(36)+'444');await page.waitForTimeout(350);assert.equal(checks,0);assert.equal(await page.locator('[data-entry-active]').count(),0);
 await input.fill(entryCode.slice(0,-1));await page.waitForTimeout(300);assert.equal(checks,0);
 const at=Date.now();await input.fill(entryCode);
 if(authenticated){await page.getByPlaceholder('البحث في الإدارة').waitFor();assert.equal(new URL(page.url()).pathname,'/admin');console.log('PASS valid session automatic entry: '+(Date.now()-at)+'ms');}
 else{const password=page.locator('input[type=password]');await password.waitFor();await page.waitForFunction(()=>!document.querySelector('input[type=password]')?.disabled);assert.equal(await input.inputValue(),'');assert.equal(await page.getByRole('textbox',{name:'إدخال إضافي'}).count(),0);const geo=await page.evaluate(()=>{const input=document.querySelector('input[type=search]').getBoundingClientRect(),mic=document.querySelector('.voice-search-button').getBoundingClientRect();return {delta:Math.abs(input.y+input.height/2-mic.y-mic.height/2),inside:mic.x>=input.x&&mic.right<=input.right};});assert.ok(geo.delta<2&&geo.inside);await page.keyboard.press('Escape');assert.equal(await page.locator('input[type=password]').count(),0);console.log('PASS expired session requires secure authentication; cleared cue; icons aligned');}
 assert.equal(checks,1);assert.equal(posts,0);assert.ok(searches.every(url=>!url.includes(entryCode)));const saved=await page.evaluate(()=>JSON.stringify([Object.entries(localStorage),Object.entries(sessionStorage)]));assert.ok(!saved.includes(entryCode));await context.close();
 }
 console.log('PASS logo and old code disabled; exact complete cue only; no cue in search requests or storage');
}finally{await browser.close();if(!published)await new Promise(resolve=>server.close(resolve));}
