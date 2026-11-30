import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const base=process.env.TEST_BASE_URL||'http://localhost:3002';
const browser=await chromium.launch({channel:'chrome',headless:true});
try {
  const context=await browser.newContext({serviceWorkers:'block'});
  const page=await context.newPage();
  let target,failed=0;
  await context.route('**/uploads/images/**',route=>{
    const url=new URL(route.request().url());
    if(!target&&url.searchParams.get('w')==='480')target=url.pathname;
    if(url.pathname===target&&failed<2){failed++;return route.abort();}
    return route.continue();
  });
  await page.goto(base,{waitUntil:'domcontentloaded'});
  await page.waitForSelector('article');
  await page.waitForFunction(()=>[...document.querySelectorAll('article img')].some(i=>i.complete&&i.naturalWidth>0));
  await page.waitForFunction(path=>[...document.querySelectorAll('article img')].some(i=>new URL(i.src).pathname===path&&i.complete&&i.naturalWidth>0),target,{timeout:20000});
  assert.equal(failed,2);
  console.log('PASS: thumbnail and original failures recover automatically without a reload');
  await context.close();
} finally {await browser.close();}
