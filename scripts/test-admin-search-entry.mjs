import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {start,server} from './test-installation.mjs';

const published=process.argv.includes('--public');
const base=process.env.TEST_BASE_URL||(published?'https://darajati-production.up.railway.app':'http://localhost:3010');
if(!published)await start();
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
 const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
 const page=await context.newPage();const adminRequests=[];const searches=[];
 page.on('request',r=>{const url=new URL(r.url());if(url.pathname.startsWith('/api/admin/'))adminRequests.push({path:url.pathname,method:r.method(),body:r.postData()});if(url.pathname.startsWith('/api/search'))searches.push(url);});
 await page.goto(base,{waitUntil:'domcontentloaded'});
 const input=page.getByRole('searchbox').first();await input.waitFor();await input.fill('legacy administration entry regression');
 await page.waitForTimeout(350);
 assert.equal(await page.locator('input[type=password]').count(),0,'public search must never become a PIN prompt');
 assert.equal(await page.locator('[data-admin-auth]').count(),0);
 assert.deepEqual(adminRequests,[],'search must not call any administration endpoint');
 assert.ok(searches.some(url=>url.searchParams.get('q')==='legacy administration entry regression'),'query remains ordinary public search');
 await input.fill('');await page.waitForTimeout(300);
 assert.equal(await page.locator('input[type=password]').count(),0);
 const entryCandidate='qaentrymarker$$';
 await input.pressSequentially(entryCandidate);
 await page.locator('[data-admin-auth="true"]').waitFor();
 assert.equal(await page.locator('input[type=password]').count(),1,'the existing search field masks a reserved admin entry');
 assert.equal(await page.locator('[data-admin-submit="true"]').count(),1,'the existing search button is reused');
 assert.equal(searches.some(url=>url.searchParams.get('q')===entryCandidate),false,'reserved entry is not sent to public search');
 await page.locator('[data-admin-submit="true"]').click();
 await page.waitForFunction(()=>window.performance.getEntriesByType('resource').some(entry=>entry.name.includes('/api/admin/verify-pin')));
 assert.ok(adminRequests.some(request=>request.path==='/api/admin/verify-pin'&&request.method==='POST'&&JSON.parse(request.body||'{}').pin===entryCandidate),'the server verifies the entry through the existing admin endpoint');
 assert.equal(searches.some(url=>Array.from(url.searchParams.values()).includes(entryCandidate)),false,'verification value never reaches public search or suggestion URLs');
 console.log('PASS: ordinary searches stay public; reserved entry uses the existing masked search field and server verification');
 await context.close();
}finally{await browser.close();if(!published)await new Promise(resolve=>server.close(resolve));}
