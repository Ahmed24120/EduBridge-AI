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

  // Offline mode: manifest and worker files are served the right way, the CSP lets the worker start,
  // and the worker registers without any console error (docs/PLAN-OFFLINE.md §4.3 point 8).
  const csp = (await page.request.get(base.href)).headers()['content-security-policy'] ?? '';
  assert.match(csp, /worker-src 'self'/);
  assert.match(csp, /manifest-src 'self'/);
  const manifest = await page.request.get(new URL('/manifest.webmanifest', base).href);
  assert.equal(manifest.status(), 200);
  assert.equal((await manifest.json()).start_url, '/');
  for (const file of ['/ngsw.json', '/ngsw-worker.js']) {
    const response = await page.request.get(new URL(file, base).href);
    assert.equal(response.status(), 200);
    const cache = response.headers()['cache-control'] ?? '';
    assert.match(cache, /max-age=0|no-cache|no-store/, file + ' must not be cached for long: ' + cache);
  }
  const ngsw = await (await page.request.get(new URL('/ngsw.json', base).href)).json();
  assert.equal(ngsw.configVersion, 1);
  assert(ngsw.assetGroups.length >= 2);
  const registered = await page.evaluate(
    () =>
      Promise.race([
        navigator.serviceWorker.ready.then(() => 'registered'),
        new Promise((resolve) => setTimeout(() => resolve('timeout'), 40000)),
      ]),
  );
  assert.equal(registered, 'registered');
  assert.deepEqual(errors, []);
  console.log('Release, assets, CSP, routes and refresh verified at', base.origin);
} finally {
  await browser.close();
}
