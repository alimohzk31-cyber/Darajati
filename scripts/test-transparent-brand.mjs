import {openSearchEntry} from './admin-entry-test-helpers.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import sharp from 'sharp';
import {chromium} from 'playwright';
const base=process.env.TEST_BASE_URL||'http://localhost:3002';
const report={version:JSON.parse(fs.readFileSync('package.json','utf8')).version,base,checks:[],errors:[]};
const pass=message=>{report.checks.push(message);console.log('PASS: '+message);};
let browser;
try {
 for(const file of ['branding/official-logo-transparent.png','public/brand/header-mark.webp','public/pwa-192x192.png','public/pwa-512x512.png','android/app/src/main/res/drawable-nodpi/brand_splash.png']) {
  const meta=await sharp(file).metadata();const stats=await sharp(file).stats();
  assert.ok(meta.hasAlpha&&stats.channels[3].min===0&&stats.channels[3].max===255,`Real transparent and opaque pixels in ${file}`);
 }
 assert.ok(fs.statSync('public/brand/header-mark.webp').size<24000,'Header asset stays small');
 pass('PNG, header, PWA and splash have genuine transparency; header stays below 24 KB');
 for(const [kind,canvas,radius] of [['Android',432,132],['PWA',512,204.8]]) {
  const subject=kind==='Android'?256:396;
  const input=await sharp('branding/official-logo-transparent.png').resize(subject,subject).png().toBuffer();
  const {data,info}=await sharp({create:{width:canvas,height:canvas,channels:4,background:{r:0,g:0,b:0,alpha:0}}}).composite([{input,gravity:'centre'}]).raw().toBuffer({resolveWithObject:true});
  let outside=0;
  for(let y=0;y<info.height;y++)for(let x=0;x<info.width;x++)if(data[(y*info.width+x)*4+3]>=128&&Math.hypot(x+.5-canvas/2,y+.5-canvas/2)>radius)outside++;
  assert.equal(outside,0,`${kind}: all solid logo detail remains inside the safe circle`);
  pass(`${kind}: no solid artwork is clipped by the safe circular mask`);
 }
 browser=await chromium.launch({channel:'chrome',headless:true});
 for(const width of [320,360,390,768]) {
  const context=await browser.newContext({viewport:{width,height:844},serviceWorkers:'block'});
  const page=await context.newPage();page.on('pageerror',e=>report.errors.push(e.message));
  await page.goto(base,{waitUntil:'domcontentloaded'});await page.waitForSelector('article');
  const brand=page.locator('header button').filter({has:page.locator('img[src*="header-mark"]')}).first();
  assert.equal(await brand.locator('img').evaluate(i=>i.complete&&i.naturalWidth>0),true);
  const input=page.locator('input[type=password]');assert.equal(await input.count(),0);
  await brand.click();await brand.click();assert.equal(await input.count(),0);
  await brand.click();assert.equal(await input.count(),0);
  const entry=await openSearchEntry(page);assert.equal(await entry.getAttribute('inputmode'),'text');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'No mobile overflow');
  await page.screenshot({path:`.test-production/transparent-brand-${width}.png`});
  pass(`At ${width}px: logo never opens administration, compact search entry fits without overflow`);
  await context.close();
 }
 assert.deepEqual(report.errors,[]);report.success=true;
} catch(error){report.success=false;report.error=error.message;console.error('FAIL: '+error.message);process.exitCode=1;}
finally {await browser?.close();fs.writeFileSync('.test-production/transparent-brand-results.json',JSON.stringify(report,null,2));}
