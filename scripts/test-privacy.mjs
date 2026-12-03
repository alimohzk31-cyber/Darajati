import {openSearchEntry} from './admin-entry-test-helpers.mjs';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {chromium,request} from 'playwright';
const base=(process.env.TEST_BASE_URL||'http://localhost:3002').replace(/\/$/,'');
const report={success:false,base,checks:[]};const pass=name=>{report.checks.push(name);console.log('PASS: '+name);};
const client=await request.newContext(),browser=await chromium.launch({channel:'chrome',headless:true});
try{
 for(const route of ['/privacy','/privacy/','/privacy-policy','/privacy.html','/privacy-policy.html']){
  const response=await client.get(base+route);assert.equal(response.status(),200);assert.match(response.headers()['content-type'],/text\/html/);assert.ok(!response.headers()['set-cookie']);const text=await response.text();assert.ok(text.includes('id="arabic"')&&text.includes('id="english"'));assert.ok(!text.includes('src="/assets/index-'));assert.ok(!/<script\b/i.test(text.replace('<script src="/theme-init.js"></script>','')));
 }pass('Every public policy URL serves the bilingual HTML document without login, app scripts or a session cookie; the existing theme initializer is preserved');
 for(const width of [320,390,1280]){
  const context=await browser.newContext({javaScriptEnabled:false,viewport:{width,height:900}}),page=await context.newPage();const requests=[];page.on('request',r=>requests.push(r.url()));
  await page.goto(base+'/privacy');await page.getByRole('heading',{level:1}).waitFor();assert.equal(await page.locator('#arabic h3').count(),10);assert.equal(await page.locator('#english h3').count(),10);
  assert.equal(await page.locator('#arabic').getAttribute('dir'),'rtl');assert.equal(await page.locator('#english').getAttribute('dir'),'ltr');assert.equal(await page.locator('form,input,script:not([src="/theme-init.js"])').count(),0);
  assert.ok(await page.locator('.brand img').evaluate(i=>i.complete&&i.naturalWidth>0));assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.screenshot({path:`.test-production/privacy-${width}-ar.png`});await page.locator('.languages a[href="#english"]').click();assert.ok(page.url().endsWith('#english'));await page.locator('#en-title').scrollIntoViewIfNeeded();await page.screenshot({path:`.test-production/privacy-${width}-en.png`});
  assert.ok(requests.every(url=>new URL(url).origin===new URL(base).origin));assert.ok(!requests.some(url=>new URL(url).pathname.startsWith('/api/')));assert.equal((await context.cookies()).length,0);
  await context.close();pass(`${width}px: Arabic/English anchors, RTL/LTR, official logo and layout work with JavaScript disabled; no API/tracker requests`);
 }
 {
  const context=await browser.newContext(),page=await context.newPage();await page.goto(base);await page.getByRole('button',{name:'دراجتي',exact:true}).waitFor();
  await page.evaluate(()=>navigator.serviceWorker.register('/sw.js',{scope:'/'}));await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  await page.getByRole('link',{name:'سياسة الخصوصية · Privacy Policy',exact:true}).click();await page.locator('#english h2').waitFor();
  await context.setOffline(true);await page.goto(base+'/privacy-policy#english');await page.locator('#english h2').waitFor();assert.ok(await page.getByRole('heading',{level:1}).count());await context.setOffline(false);
  const missingApi=await page.goto(base+'/api/privacy');assert.equal(missingApi.status(),404);assert.equal(await page.locator('#english').count(),0);await page.goto(base+'/privacy');
  await page.locator('header .home').click();const brand=page.getByRole('button',{name:'دراجتي',exact:true});await brand.waitFor();await brand.click();await brand.click();await brand.click();assert.equal(await page.locator('input[type=password]').count(),0);const entry=await openSearchEntry(page);assert.equal(await entry.getAttribute('inputmode'),'text');
  await context.close();pass('A real controlling Service Worker serves the policy instead of the SPA, also Offline; return home preserves the compact search entry and disables logo-based access');
 }
 report.success=true;
}catch(error){report.error=error.stack;console.error('FAIL: '+error.message);process.exitCode=1;}
finally{await browser.close();await client.dispose();fs.writeFileSync('.test-production/privacy-results.json',JSON.stringify(report,null,2));}
