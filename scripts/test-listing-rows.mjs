import fs from 'node:fs';import assert from 'node:assert/strict';import {chromium} from 'playwright';
const base=process.env.TEST_BASE_URL||'http://localhost:3002';const checks=[];const browser=await chromium.launch({channel:'chrome',headless:true});
try{
 for(const width of [320,390,768,1280])for(const theme of ['light','dark']){
  const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block'});await context.addInitScript(theme=>localStorage.setItem('darajati_theme',theme),theme);const page=await context.newPage();const errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.goto(base);await page.locator('article').first().waitFor();const cards=page.locator('article');assert.ok(await cards.count()>1);
  for(const card of await cards.all())await card.scrollIntoViewIfNeeded();
  await page.waitForFunction(()=>[...document.querySelectorAll('article')].every(card=>{const image=card.querySelector('img');return image?.complete&&image.naturalWidth>0&&getComputedStyle(image).opacity==='1';}),null,{timeout:60000});
  const geometry=await cards.evaluateAll(cards=>cards.map(card=>{const image=card.querySelector('.listing-card__image'),body=card.querySelector('.listing-card__body'),favorite=card.querySelector('.listing-card__favorite');return {card:card.getBoundingClientRect().toJSON(),image:image.getBoundingClientRect().toJSON(),body:body.getBoundingClientRect().toJSON(),favorite:favorite.getBoundingClientRect().toJSON(),date:!!card.querySelector('time[datetime]'),dateBottom:card.querySelector('time').getBoundingClientRect().bottom,layout:card.dataset.layout};}));
  for(let i=0;i<geometry.length;i++){const row=geometry[i];assert.equal(row.layout,'row');assert.ok(row.date);assert.ok(row.dateBottom<=row.card.bottom);assert.ok(Math.abs(row.card.width-geometry[0].card.width)<1);assert.ok(Math.abs(row.card.height-geometry[0].card.height)<1);assert.ok(Math.abs(row.image.width-geometry[0].image.width)<1);assert.ok(row.image.x>row.body.x);assert.ok(row.favorite.x<row.image.x);if(i)assert.ok(row.card.top>=geometry[i-1].card.bottom);}
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert.equal(await page.locator('.reference-slider__slide').count(),20);assert.equal(await page.locator('html').getAttribute('data-theme'),theme);
  const card=cards.first();await card.scrollIntoViewIfNeeded();const favorite=card.getByRole('button',{name:'إضافة إلى المفضلة',exact:true});await favorite.click();assert.ok(await card.getByRole('button',{name:'إزالة من المفضلة',exact:true}).isVisible());assert.equal(await page.locator('article').count(),geometry.length);assert.deepEqual(errors,[]);
  await page.screenshot({path:`.test-production/listing-rows-${width}-${theme}.png`,fullPage:true});checks.push(`${width}px ${theme}: uniform single rows, right images, left favorites, date, all real images decoded, twenty slides, no overflow`);console.log('PASS: '+checks.at(-1));await context.close();
 }
 fs.writeFileSync('.test-production/listing-rows-results.json',JSON.stringify({success:true,base,checks},null,2));
}finally{await browser.close();}
