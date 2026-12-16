import { chromium } from 'playwright-core';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const base = new URL(process.argv[2]);
assert(base.protocol === 'https:' || base.origin === 'http://127.0.0.1:8789');
const expected = JSON.parse(readFileSync('dist/edubridge-ai/browser/version.json', 'utf8')).commit;
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
  headless: true,
});
try {
  const page = await browser.newPage({
    viewport: { width: 360, height: 800 },
    reducedMotion: 'reduce',
  });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.name));
  page.on('request', (r) => {
    if (
      /^https?:\/\/(127\.0\.0\.1|localhost)/i.test(r.url()) &&
      !r.url().startsWith(base.origin + '/')
    )
      errors.push('unexpected loopback');
  });
  page.on('response', (r) => {
    if (r.url().startsWith(base.origin + '/') && r.status() >= 400) errors.push(r.status());
  });
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text().slice(0, 80));
  });
  const version = await page.request.get(new URL('/version.json', base).href);
  assert.equal((await version.json()).commit, expected);
  for (const path of ['/', '/start', '/review', '/chat', '/insights']) {
    const response = await page.goto(new URL(path, base).href);
    assert.equal(response.status(), 200);
    assert.match(response.headers()['content-security-policy'] ?? '', /frame-ancestors 'none'/);
    assert.equal(response.headers()['x-content-type-options'], 'nosniff');
    await page.locator('app-root h1, app-root h2').first().waitFor({ timeout: 10000 });
    await page.evaluate(() => document.fonts.ready);
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      true,
    );
  }
  await page.reload();
  await page.locator('app-root h1, app-root h2').first().waitFor();
  assert.deepEqual(errors, []);
  console.log('Release, assets, CSP, routes and refresh verified at', base.origin);
} finally {
  await browser.close();
}
