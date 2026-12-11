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
 page.on('request',r=>{const url=new URL(r.url());if(url.pathname.startsWith('/api/admin/'))adminRequests.push(url.pathname);if(url.pathname==='/api/search')searches.push(url);});
 await page.goto(base,{waitUntil:'domcontentloaded'});await page.locator('article').first().waitFor();
 const input=page.getByRole('searchbox').first();await input.fill('legacy administration entry regression');
 await page.waitForTimeout(350);
 assert.equal(await page.locator('input[type=password]').count(),0,'public search must never become a PIN prompt');
 assert.equal(await page.locator('[data-admin-auth]').count(),0);
 assert.deepEqual(adminRequests,[],'search must not call any administration endpoint');
 assert.ok(searches.some(url=>url.searchParams.get('q')==='legacy administration entry regression'),'query remains ordinary public search');
 await input.fill('');await page.waitForTimeout(300);
 assert.equal(await page.locator('input[type=password]').count(),0);
 console.log('PASS: public search never opens administration; ordinary search remains functional');
 await context.close();
}finally{await browser.close();if(!published)await new Promise(resolve=>server.close(resolve));}
