import assert from 'node:assert/strict';
import { chromium } from 'playwright';
const browser = await chromium.launch({channel:'chrome', headless:true});
const base = process.env.TEST_BASE_URL || 'http://localhost:3002';
try {
  for (const width of [360, 390, 1280]) {
    const context = await browser.newContext({viewport:{width,height:844},serviceWorkers:'block'});
    const page = await context.newPage();
    await page.goto(base);
    await page.getByRole('heading',{name:'أحدث الدراجات',exact:true}).waitFor();
    await page.evaluate(() => {
      const event = new Event('beforeinstallprompt');
      event.prompt = async () => {};
      event.userChoice = Promise.resolve({outcome:'dismissed'});
      window.dispatchEvent(event);
    });
    const button = page.getByRole('button',{name:'تثبيت التطبيق',exact:true});
    await button.waitFor();
    assert.equal(await page.getByText('تصفية وترتيب',{exact:true}).count(),0);
    assert.equal(await page.locator('footer button').count(),0);
    assert.match(await page.locator('footer').innerText(),/دراجتي \| من العراق إلى كل العالم/);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    const aligned = await button.evaluate(button => {
      const row = button.parentElement;
      const headingBox = row.querySelector('h2').getBoundingClientRect();
      const buttonBox = button.getBoundingClientRect();
      return Math.abs(headingBox.y+headingBox.height/2-buttonBox.y-buttonBox.height/2)<3;
    });
    assert.ok(aligned,'Install button aligns with the section title');
    await context.setOffline(true);
    await page.getByText('لا يوجد اتصال بالإنترنت',{exact:true}).waitFor();
    await context.setOffline(false);
    await page.getByText('لا يوجد اتصال بالإنترنت',{exact:true}).waitFor({state:'detached'});
    await page.evaluate(() => window.dispatchEvent(new Event('appinstalled')));
    await button.waitFor({state:'detached'});
    console.log(`PASS: interface, install lifecycle and connection at ${width}px`);
    await context.close();
  }
  for (const mode of ['standalone','android']) {
    const context = await browser.newContext({serviceWorkers:'block', ...(mode==='android'?{userAgent:'Mozilla/5.0 (Linux; Android 14; Device; wv) AppleWebKit/537.36 Version/4.0 Chrome/130.0 Mobile Safari/537.36'}:{})});
    if(mode==='standalone') await context.addInitScript(() => {const match=window.matchMedia.bind(window);window.matchMedia=q=>{const result=match(q);if(q==='(display-mode: standalone)')Object.defineProperty(result,'matches',{value:true});return result;};});
    const page=await context.newPage(); await page.goto(base);
    await page.getByRole('heading',{name:'أحدث الدراجات',exact:true}).waitFor();
    await page.evaluate(() => window.dispatchEvent(new Event('beforeinstallprompt')));
    assert.equal(await page.getByRole('button',{name:'تثبيت التطبيق',exact:true}).count(),0);
    console.log(`PASS: install hidden in ${mode}`);await context.close();
  }
} finally { await browser.close(); }
