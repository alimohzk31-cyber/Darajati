import fs from 'node:fs';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {start,server} from './test-installation.mjs';
await start();const browser=await chromium.launch({channel:'chrome',headless:true});const results=[];
try{for(const slow of [false,true]){
 const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'}),page=await context.newPage();page.setDefaultTimeout(30000);
 if(slow){const cdp=await context.newCDPSession(page);await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:400,downloadThroughput:750*1024/8,uploadThroughput:250*1024/8});}
 const reads=[],errors=[];let authAt=0;page.on('pageerror',error=>errors.push(error.message));
 await context.route('**/api/admin/**',async route=>{
  const p=new URL(route.request().url()).pathname;reads.push(p);
  if(p.endsWith('verify-pin')){await route.fulfill({json:{authenticated:true,username:'admin',role:'admin',csrfToken:'qa-performance-csrf'}});authAt=Date.now();return;}
  if(p.endsWith('auth-status'))return route.fulfill({json:{authenticated:true,username:'admin',role:'admin',csrfToken:'qa-performance-csrf'}});
  if(p.endsWith('overview')){await new Promise(r=>setTimeout(r,2500));return route.fulfill({json:{totalVisits:123,publishedListings:2,pendingListings:1,rejectedListings:0,totalCategories:6,openReports:0,unreadNotifications:0,activitySeries:[],categoryDistribution:[]}});}
  if(p.endsWith('settings'))return route.fulfill({json:{}});
  if(p.endsWith('synonyms'))return route.fulfill({json:{synonyms:[],knownBrands:[]}});
  return route.fulfill({json:[]});
 });
 await page.goto('http://localhost:3010');const brand=page.getByRole('button',{name:'دراجتي',exact:true});await brand.click();await brand.click();await brand.click();
 await page.locator('input[type=password]').fill('QA-Performance-2026!');await page.getByPlaceholder('البحث في الإدارة').waitFor();const shellMs=Date.now()-authAt;assert.ok(authAt&&shellMs<1000,`Authenticated shell within one second: ${shellMs}ms`);
 assert.equal(reads.filter(p=>p.endsWith('auth-status')).length,0);assert.equal(reads.filter(p=>p.endsWith('overview')).length,1);assert.equal(reads.length,2);
 const menu=page.getByRole('button',{name:'فتح القائمة الجانبية',exact:true});await menu.click();await page.getByRole('button',{name:'المنشورات',exact:true}).last().click();
 await page.waitForTimeout(300);assert.equal(reads.filter(p=>p.endsWith('listings')).length,1);assert.ok(!reads.some(p=>/settings|synonyms|sliders|reports|audit-logs/.test(p)));
 // Reopening a loaded section reuses component memory, not Offline persistence.
 await menu.click();await page.getByRole('button',{name:'الإعدادات',exact:true}).last().click();await page.waitForTimeout(200);assert.ok(reads.some(p=>p.endsWith('settings'))&&reads.some(p=>p.endsWith('audit-logs')));
 assert.deepEqual(errors,[]);results.push({weakNetwork:slow,authToInteractiveShellMs:shellMs,initialAdminRequests:2,deferredOverviewMs:2500,lazySectionLoading:true});console.log(JSON.stringify(results.at(-1)));await context.close();
 }fs.writeFileSync('.test-production/admin-performance-ui.json',JSON.stringify({success:true,results},null,2));
}catch(error){fs.writeFileSync('.test-production/admin-performance-ui.json',JSON.stringify({success:false,results,error:error.stack},null,2));throw error;}
finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
