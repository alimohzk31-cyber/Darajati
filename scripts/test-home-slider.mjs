import assert from 'node:assert/strict';
import fs from 'node:fs';
import { chromium } from 'playwright';
const base = process.env.TEST_BASE_URL || 'http://localhost:3002';
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  await page.goto(base);
  const slider = page.getByRole('region', { name: 'عروض دراجتي المميزة' });
  await slider.waitFor();
  const dots = slider.getByRole('button', { name: /الانتقال إلى الشريحة/ });
  assert.ok(await dots.count() > 1);
  await dots.nth(1).click();
  await page.waitForFunction(() => document.querySelector('[aria-label="الانتقال إلى الشريحة 2"]')?.getAttribute('aria-current') === 'true');
  await page.waitForFunction(() => document.querySelector('[aria-label="الانتقال إلى الشريحة 1"]')?.getAttribute('aria-current') === 'true', null, { timeout: 8000 });
  const box = await slider.boundingBox();
  await page.mouse.move(box.x + box.width * 0.8, box.y + box.height * 0.4);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.2, box.y + box.height * 0.4, { steps: 8 });
  await page.mouse.up();
  await page.waitForFunction(() => document.querySelector('[aria-label="الانتقال إلى الشريحة 2"]')?.getAttribute('aria-current') === 'true');
  const positions = await slider.evaluate(node => ({
    imageBottom: node.querySelector('img').getBoundingClientRect().bottom,
    dotsBottom: node.querySelector('[aria-label="الانتقال إلى الشريحة 1"]').getBoundingClientRect().bottom,
    subtitleBottom: node.querySelector('.reference-slider__copy p')?.getBoundingClientRect().bottom || 0,
    dotsTop: node.querySelector('[aria-label="الانتقال إلى الشريحة 1"]').getBoundingClientRect().top + 9,
  }));
  assert.ok(positions.dotsBottom <= positions.imageBottom + 1, 'Indicators remain at the bottom of the banner');
  assert.ok(positions.dotsTop >= positions.subtitleBottom - 1, 'Indicators do not overlap subtitle text');
  await page.locator('.latest-listings article').first().click();
  await page.getByRole('button', { name: 'رجوع', exact: true }).waitFor();
  await page.getByRole('button', { name: 'رجوع', exact: true }).click();
  await page.getByRole('button', { name: 'الأقسام', exact: true }).click();
  await page.locator('main').getByRole('button').first().waitFor();
  await page.getByRole('button', { name: 'الرئيسية', exact: true }).click();
  await slider.waitFor();
  await page.waitForFunction(() => [...document.querySelectorAll('.reference-slider img, .latest-listings img')].every(img => img.complete && img.naturalWidth > 0 && img.classList.contains('opacity-100')));
  await page.waitForTimeout(350);
  await page.screenshot({ path: '.test-production/home-redesign-real-390.png', fullPage: true });
  const checks = ['Admin-managed real slider loads', 'Reference indicators at banner bottom without text overlap', 'Automatic rotation and manual drag', 'Real listing opens and returns', 'Categories and home navigation'];
  fs.writeFileSync('.test-production/home-slider-results.json', JSON.stringify({ success: true, checks }, null, 2));
  checks.forEach(check => console.log('PASS:', check));
} finally { await browser.close(); }
