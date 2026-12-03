import assert from 'node:assert/strict';
import fs from 'node:fs';
import {chromium} from 'playwright';
const base=process.env.TEST_BASE_URL||'http://localhost:3002';
const browser=await chromium.launch({channel:'chrome',headless:true});const checks=[];
async function inspect(page){
 const button=page.locator('.voice-search-button'),mic=button.locator('svg');await button.waitFor();assert.ok(await mic.isVisible());
 const geometry=await button.evaluate(el=>{const r=el.getBoundingClientRect(),input=el.parentElement.querySelector('input').getBoundingClientRect();const top=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return{left:r.left,inputLeft:input.left,inputRight:input.right,width:r.width,height:r.height,color:getComputedStyle(el.querySelector('svg')).color,clickable:el.contains(top)};});
 assert.equal(geometry.color,'rgb(249, 107, 17)');assert.ok(geometry.width>=44&&geometry.height>=44&&geometry.clickable);assert.ok(Math.abs(geometry.left-geometry.inputLeft)<1&&geometry.left+geometry.width<geometry.inputRight);
 assert.equal(await page.locator('.voice-search-panel').count(),0);assert.equal(await page.getByRole('combobox',{name:'لغة البحث الصوتي'}).count(),0);
}
try{
 for(const width of [320,390,1280])for(const theme of ['light','dark']){
  const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block'});await context.addInitScript(theme=>{localStorage.setItem('darajati_theme',theme);window.SpeechRecognition=undefined;window.webkitSpeechRecognition=undefined;},theme);
  const page=await context.newPage();await page.goto(base);await inspect(page);await page.getByRole('button',{name:'البحث بالصوت',exact:true}).click();assert.ok(await page.locator('.voice-search-notice').isVisible());await inspect(page);
  await page.getByPlaceholder('ابحث باللهجة العراقية أو بصوتك').fill('أريد خوذة');await inspect(page);await page.screenshot({path:`.test-production/voice-visible-${width}-${theme}.png`});
  await page.getByRole('button',{name:'الأقسام',exact:true}).click();const category=page.locator('main button').first();await category.waitFor();await category.click();await inspect(page);
  checks.push(`${width}px ${theme}: permanent orange microphone, left alignment, unobstructed 44px touch target, visible unsupported notice, home and category search`);await context.close();
 }
 fs.writeFileSync('.test-production/voice-visibility-results.json',JSON.stringify({success:true,base,checks},null,2));checks.forEach(c=>console.log('PASS: '+c));
}finally{await browser.close();}
