import fs from 'node:fs';import assert from 'node:assert/strict';import {chromium} from 'playwright';
import {searchLocalListings} from '../shared/smartSearch.ts';import {rows,categories} from './search-test-corpus.mjs';
const base=process.env.TEST_BASE_URL||'http://localhost:3002';const browser=await chromium.launch({channel:'chrome',headless:true});const checks=[];
try{
 const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});const page=await context.newPage();
 await page.route('**/api/search*',async route=>{const u=new URL(route.request().url());if(u.pathname!=='/api/search')return route.continue();const body=searchLocalListings({q:u.searchParams.get('q')||''},rows,categories);await route.fulfill({json:body,headers:{'X-Darajati-Live':'1'}});});
 await page.goto(base);await page.locator('article').first().waitFor();const input=page.getByPlaceholder('ابحث باللهجة العراقية أو بصوتك');
 for(const q of ['أريد دراجة','أدور على أربعة قير','أريد دايوان','أريد بايسكل شحن','أريد كاسك','أريد تصليح']){
  await input.fill(q);await page.waitForResponse(r=>new URL(r.url()).pathname==='/api/search'&&new URL(r.url()).searchParams.get('q')===q);await page.locator('[data-search-results] article').first().waitFor();
  assert.equal(await page.getByText(/حدد النوع|حدّد النوع|ما لقينا|الاختلاف:|الوصف لا يذكر|مسح جميع الفلاتر|إضافة دراجة الآن|تم تحويل الكلام إلى نص/).count(),0);assert.equal(await page.locator('.voice-search-panel').count(),0);
  const first=await page.locator('[data-search-results] article').first().boundingBox(),bar=await input.boundingBox(),hero=await page.locator('.home-hero-shell').boundingBox();assert.ok(first.y>bar.y&&first.y-bar.y<100&&hero.y>first.y);checks.push(q);
 }
 await input.fill('هوندا أقل من 1 ألف');await page.getByRole('heading',{name:'نتائج مشابهة',exact:true}).waitFor();assert.equal(await page.locator('[data-search-empty]').count(),0);assert.equal(await page.getByText(/الاختلاف:|الوصف لا يذكر/).count(),0);checks.push('Similar results have only a small heading');
 await input.fill('كلمةغيرموجودةبتاتاً');await page.locator('[data-search-empty]').waitFor();assert.equal(await page.locator('[data-search-empty]').innerText(),'لا توجد نتائج مطابقة');assert.equal(await page.locator('[data-search-empty] button').count(),0);checks.push('Empty results are a quiet one-line message');await page.screenshot({path:'.test-production/search-clean-empty.png'});
 await input.fill('');await page.getByRole('heading',{name:'أحدث الدراجات',exact:true}).waitFor();assert.equal(await page.locator('.reference-slider__slide').count(),20);checks.push('Clearing search restores original home and 20 slides');
 fs.writeFileSync('.test-production/search-clean-ui-results.json',JSON.stringify({success:true,base,fixtures:'browser-local annotated search rows; no database writes',checks},null,2));checks.forEach(c=>console.log('PASS: '+c));await context.close();
}finally{await browser.close();}
