import assert from 'node:assert/strict';
import fs from 'node:fs';
import { chromium } from 'playwright';

const base = process.env.TEST_BASE_URL || 'http://localhost:3002';
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const checks = [];
try {
  const response = await fetch(`${base}/api/search`);
  assert.ok(response.ok);
  const original = await response.json();
  assert.ok(original.items.length, 'Existing real listings required');
  for (const width of [320, 360, 390, 430, 768, 1280]) {
    const context = await browser.newContext({ viewport: { width, height: 900 }, serviceWorkers: 'block' });
    // Browser-only replicas of real records exercise multi-page layout without database writes.
    const fixtures = Array.from({ length: 17 }, (_, i) => ({ ...original.items[i % original.items.length], id: 900000 + i }));
    await context.route('**/api/search?*', route => route.fulfill({ json: { ...original, items: fixtures } }));
    const page = await context.newPage();
    await page.goto(base);
    const cards = page.locator('.latest-listings article');
    await cards.first().waitFor();
    await page.getByRole('region', { name: 'عروض دراجتي المميزة' }).waitFor();
    assert.equal(await cards.count(), 12);
    const geometry = await cards.evaluateAll(nodes => nodes.map(node => {
      const box = node.getBoundingClientRect();
      const image = node.querySelector('.listing-card__image').getBoundingClientRect();
      const body = node.querySelector('.listing-card__body').getBoundingClientRect();
      return { layout: node.dataset.layout, x: box.x, y: box.y, width: box.width, height: box.height, imageX: image.x, imageY: image.y, bodyX: body.x, bodyY: body.y };
    }));
    for (let i = 0; i < geometry.length; i++) {
      const card = geometry[i];
      assert.equal(card.layout, i % 4 === 0 ? 'wide' : 'compact');
      if (i % 4 === 0) {
        assert.ok(card.width > width * 0.7);
        assert.ok(card.imageX > card.bodyX, 'Wide image is on the right');
      } else {
        assert.ok(card.bodyY > card.imageY, 'Compact image precedes text');
        const first = geometry[i - ((i - 1) % 4)];
        assert.ok(Math.abs(card.y - first.y) < 2, 'Three compact cards share a row');
        assert.ok(Math.abs(card.width - first.width) < 2);
      }
    }
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    const favorite = cards.first().getByRole('button', { name: 'إضافة إلى المفضلة', exact: true });
    await favorite.click();
    await cards.first().getByRole('button', { name: 'إزالة من المفضلة', exact: true }).waitFor();
    assert.equal(new URL(page.url()).searchParams.has('listing'), false, 'Favorite does not open details');
    await page.getByRole('button', { name: 'عرض المزيد من الدراجات', exact: true }).click();
    assert.equal(await cards.count(), 17);
    assert.equal(await page.getByRole('button', { name: 'عرض المزيد من الدراجات', exact: true }).count(), 0);
    assert.equal(await cards.nth(16).getAttribute('data-layout'), 'wide');
    assert.equal(await cards.nth(5).locator('img').getAttribute('loading'), 'lazy');
    await page.screenshot({ path: `.test-production/home-redesign-${width}.png`, fullPage: true });
    checks.push(`${width}px: repeating 1+3 layout, RTL images, equal card widths, pagination, favorites, lazy images, no horizontal overflow`);
    console.log('PASS:', checks.at(-1));
    await context.close();
  }
  fs.writeFileSync('.test-production/home-redesign-results.json', JSON.stringify({ success: true, checks, fixtures: 'Browser-only copies of real QA records; no database mutations' }, null, 2));
} finally { await browser.close(); }
