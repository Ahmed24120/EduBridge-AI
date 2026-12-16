// Offline mode, part 2 (PLAN-OFFLINE §4.3 and §5): updates, emergency exit and safety worker.
// Own small server with the Cloudflare headers and the same « unknown path → index.html » fallback.
// Run with `npm run test:offline-update` (production build in dist/ is needed). Chromium and WebKit.
import { chromium, webkit } from 'playwright-core';
import { cpSync, mkdtempSync, readFileSync, writeFileSync, rmSync, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { extname, join, relative } from 'node:path';
import assert from 'node:assert/strict';

const dist = 'dist/edubridge-ai/browser';
const axeSource = readFileSync('node_modules/axe-core/axe.min.js', 'utf8');
const wanted = (process.env.OFFLINE_BROWSERS ?? 'chromium,webkit').split(',');
const work = mkdtempSync(join(tmpdir(), 'edu-update-'));
const failures = [];
let checks = 0;
async function check(label, fn) {
  try {
    await fn();
    checks++;
  } catch (error) {
    failures.push(`${label}: ${String(error.message ?? error).split('\n').slice(0, 3).join(' / ')}`);
  }
}

/** Builds the manifest (ngsw.json) of a site folder like `ng build` does (the tool wants a path from the current folder). */
const regenerate = (dir) => execFileSync('node_modules/.bin/ngsw-config', [relative(process.cwd(), dir), 'ngsw-config.json'], { stdio: 'pipe' });

/** A new version = the home page with a marker the page can read about itself (and its own manifest). */
const mark = (dir, id) =>
  writeFileSync(join(dir, 'index.html'), readFileSync(join(dir, 'index.html'), 'utf8').replace(/<meta name="build"[^>]*>/, '').replace('</head>', `<meta name="build" content="${id}"></head>`));

// ---- Three versions of the site on disk: A (the build), B (A + a change, with its own ngsw.json), SAFE (A with the safety worker).
const A = join(work, 'A');
const B = join(work, 'B');
const SAFE = join(work, 'SAFE');
cpSync(dist, A, { recursive: true });
cpSync(dist, B, { recursive: true });
cpSync(dist, SAFE, { recursive: true });
mark(B, 'B');
regenerate(B);
cpSync('node_modules/@angular/service-worker/safety-worker.js', join(SAFE, 'ngsw-worker.js'));

const headerBlock = readFileSync(join(dist, '_headers'), 'utf8')
  .split('\n')
  .slice(1)
  .map((line) => line.trim())
  .filter(Boolean)
  .map((line) => [line.slice(0, line.indexOf(':')), line.slice(line.indexOf(':') + 1).trim()]);
const TYPES = { '.html': 'text/html', '.js': 'application/javascript', '.json': 'application/json', '.css': 'text/css', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json' };

let current = A;
/** Paths answered with the home page like Cloudflare Pages does when the file does not exist. */
const server = createServer((request, response) => {
  const path = decodeURIComponent(new URL(request.url, 'http://x').pathname);
  let file = join(current, path);
  if (!existsSync(file) || !statSync(file).isFile()) file = join(current, 'index.html');
  for (const [name, value] of headerBlock) response.setHeader(name, value);
  response.setHeader('Content-Type', TYPES[extname(file)] ?? 'application/octet-stream');
  response.end(readFileSync(file));
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}`;

const launch = {
  chromium: () => chromium.launch({ executablePath: process.env.CHROME_PATH || undefined }),
  webkit: () => webkit.launch(),
};

async function installed(page) {
  await page.goto(base + '/');
  await page.locator('app-root h1').first().waitFor();
  await page.waitForFunction(
    async () => {
      if (!navigator.serviceWorker?.controller) return false;
      const names = (await caches.keys()).filter((n) => n.endsWith(':assets:app:cache'));
      if (!(names.length > 0 && (await (await caches.open(names[0])).keys()).length >= 50)) return false;
      // The worker has linked this tab to the version it runs (it hears about a new version only then).
      return /Clients: \S/.test(await (await fetch('/ngsw/state')).text());
    },
    null,
    { timeout: 60000, polling: 500 },
  );
}
const pageVersion = (page) => page.evaluate(() => document.querySelector('meta[name=build]')?.getAttribute('content') ?? 'A');
const nudge = (page) => page.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); });

async function run(name) {
  const browser = await launch[name]();
  const t = (label, fn) => check(`${name} · ${label}`, fn);
  try {
    // ---- U. A new version comes out while a lesson is open.
    current = A;
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await t('U1 version A installed and running', async () => {
      await installed(page);
      assert.equal(await pageVersion(page), 'A');
    });
    await t('U2 a new version is ready: a banner offers « Reload », the lesson is NOT reloaded', async () => {
      await page.locator('#demo-lessons button').first().click();
      await page.waitForURL('**/lesson');
      await page.getByRole('button', { name: 'Check my understanding' }).click();
      await page.locator('input[type=radio]').first().waitFor();
      await page.evaluate(() => { window.__stay = 'still here'; });
      if (process.env.DEBUG_UPDATE) await page.evaluate(() => { window.__sw = []; navigator.serviceWorker.addEventListener('message', (e) => window.__sw.push(e.data?.type)); });
      current = B;
      await nudge(page);
      if (process.env.DEBUG_UPDATE) {
        for (let k = 0; k < 6; k++) {
          await page.waitForTimeout(1000);
          console.log(name, k, await page.evaluate(async () => (await (await fetch('/ngsw/state')).text()).split('\n').filter((l) => /Clients|=== Version|Driver state/.test(l)).map((l) => l.slice(0, 60)).join(' | ')), JSON.stringify(await page.evaluate(() => window.__sw)));
        }
      }
      await page.locator('app-connection-banner').getByText('A new version is ready.').waitFor({ timeout: 30000 });
      assert.equal(await page.locator('app-connection-banner button').innerText(), 'Reload');
      assert.equal(await page.evaluate(() => window.__stay), 'still here'); // no automatic reload during a question
      assert.equal((await page.locator('input[type=radio]').count()) > 0, true);
      assert.equal(await pageVersion(page), 'A'); // this tab keeps its version until a reload
      // The banner itself is accessible (axe on the whole page, with the banner shown).
      await page.evaluate(axeSource);
      const violations = await page.evaluate(async () => (await axe.run({ runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } })).violations.map((v) => v.id + ' ' + v.nodes.map((n) => n.target.join(' ')).join(',')));
      assert.deepEqual(violations, []);
    });
    await t('U3 back on Learn (nothing in progress) the page reloads by itself and runs version B', async () => {
      await page.getByRole('link', { name: 'Learn' }).first().click();
      await page.waitForFunction(() => window.__stay === undefined, null, { timeout: 30000 }); // the page was reloaded
      await page.locator('app-root h1').first().waitFor();
      assert.equal(await pageVersion(page), 'B');
      assert.equal(await page.locator('app-connection-banner button').count(), 0);
    });
    await t('U4 the « Reload » button also works (a second version, C, comes out)', async () => {
      const C = join(work, 'C');
      cpSync(B, C, { recursive: true });
      mark(C, 'C');
      regenerate(C);
      current = C;
      await page.goto(base + '/settings'); // not Learn: no automatic reload
      await page.evaluate(() => { window.__stay = 'still here'; });
      await nudge(page);
      await page.locator('app-connection-banner').getByText('A new version is ready.').waitFor({ timeout: 30000 });
      await page.locator('app-connection-banner button', { hasText: 'Reload' }).click();
      await page.waitForFunction(() => window.__stay === undefined, null, { timeout: 30000 });
      assert.equal(await pageVersion(page), 'C');
    });
    await t('U5 no error on the page during the whole update', async () => {
      assert.deepEqual(errors, []);
    });
    await ctx.close();

    // ---- R. Emergency exit /?reset-offline=1: the worker and ITS caches go, the student's data stays.
    current = A;
    const rctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const rpage = await rctx.newPage();
    await t('R1 /?reset-offline=1 removes the service worker and its caches, never the student data', async () => {
      await installed(rpage);
      await rpage.evaluate(async () => {
        localStorage.setItem('edubridge.keep-me', 'yes');
        await new Promise((resolve) => { const o = indexedDB.open('edubridge.keep-me', 1); o.onupgradeneeded = () => o.result.createObjectStore('s'); o.onsuccess = () => { const tx = o.result.transaction('s', 'readwrite'); tx.objectStore('s').put('kept', 'k'); tx.oncomplete = () => { o.result.close(); resolve(); }; }; });
        await caches.open('student-owned-cache'); // a cache that is not the worker's must survive
      });
      // What the reset DOES is recorded (the app registers its worker again right after, so the end state
      // alone would not prove it): calls to unregister() and to caches.delete(), kept in sessionStorage
      // because the page is replaced at the end of the reset.
      await rctx.addInitScript(() => {
        const note = (kind, value) => {
          const log = JSON.parse(sessionStorage.getItem('__reset') ?? '{"unregistered":0,"deleted":[]}');
          if (kind === 'unregister') log.unregistered++;
          else log.deleted.push(value);
          sessionStorage.setItem('__reset', JSON.stringify(log));
        };
        const unregister = ServiceWorkerRegistration.prototype.unregister;
        ServiceWorkerRegistration.prototype.unregister = function (...a) { note('unregister'); return unregister.apply(this, a); };
        const remove = CacheStorage.prototype.delete;
        CacheStorage.prototype.delete = function (name) { note('delete', name); return remove.call(this, name); };
      });
      await rpage.goto(base + '/?reset-offline=1');
      await rpage.waitForURL((url) => !url.search.includes('reset-offline'), { timeout: 30000 });
      await rpage.locator('app-root h1').first().waitFor({ timeout: 30000 });
      const state = await rpage.evaluate(async () => ({
        reset: JSON.parse(sessionStorage.getItem('__reset') ?? 'null'),
        otherCache: (await caches.keys()).includes('student-owned-cache'),
        local: localStorage.getItem('edubridge.keep-me'),
        idb: await new Promise((resolve) => { const o = indexedDB.open('edubridge.keep-me'); o.onsuccess = () => { const g = o.result.transaction('s').objectStore('s').get('k'); g.onsuccess = () => resolve(g.result); }; o.onerror = () => resolve('error'); }),
      }));
      assert.ok(state.reset && state.reset.unregistered >= 1, 'the worker was not unregistered: ' + JSON.stringify(state.reset));
      assert.ok(state.reset.deleted.length >= 1 && state.reset.deleted.every((n) => n.startsWith('ngsw:')), 'only ngsw caches may be deleted: ' + JSON.stringify(state.reset.deleted));
      assert.deepEqual({ otherCache: state.otherCache, local: state.local, idb: state.idb }, { otherCache: true, local: 'yes', idb: 'kept' });
      assert.equal(new URL(rpage.url()).pathname, '/');
    });
    await rctx.close();

    // ---- S. Removing the worker in production: serve the safety worker at /ngsw-worker.js.
    current = A;
    const sctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const spage = await sctx.newPage();
    await t('S1 safety worker served at /ngsw-worker.js: installed workers remove themselves and their caches', async () => {
      await installed(spage);
      current = SAFE;
      // update() can fail for a moment while the worker is being replaced: try again a few times.
      for (let attempt = 0; attempt < 6; attempt++) {
        const done = await spage.evaluate(async () => { try { const r = await navigator.serviceWorker.getRegistration(); await r?.update(); return true; } catch { return false; } });
        if (done) break;
        await spage.waitForTimeout(500);
      }
      await spage.waitForFunction(
        async () => (await navigator.serviceWorker.getRegistrations()).length === 0 && !(await caches.keys()).some((n) => n.startsWith('ngsw:')),
        null,
        { timeout: 30000, polling: 500 },
      );
    });
    await t('S2 after that the site still opens from the network (the worker is gone for good)', async () => {
      const response = await spage.goto(base + '/review');
      assert.equal(response.status(), 200);
      await spage.locator('app-root h1').first().waitFor();
    });
    await sctx.close();

    // ---- N. What the doc calls the « fail-safe » (delete ngsw.json): with the Pages fallback it answers 200 with HTML.
    current = A;
    const nctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const npage = await nctx.newPage();
    await t('N1 deleting ngsw.json is NOT a way out here (the fallback serves the home page with 200): the worker stays', async () => {
      await installed(npage);
      const NOJSON = join(work, 'NOJSON');
      cpSync(A, NOJSON, { recursive: true });
      rmSync(join(NOJSON, 'ngsw.json'));
      current = NOJSON;
      const answer = await npage.evaluate(async () => { const r = await fetch('/ngsw.json?probe=1', { cache: 'no-store' }); return [r.status, (r.headers.get('content-type') ?? '').split(';')[0]]; });
      assert.deepEqual(answer, [200, 'text/html']);
      await nudge(npage);
      await npage.waitForTimeout(3000);
      assert.equal(await npage.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length), 1);
    });
    await nctx.close();
  } finally {
    await browser.close();
  }
}

try {
  for (const name of wanted) await run(name);
} finally {
  server.close();
  rmSync(work, { recursive: true, force: true });
}
console.log(`offline update checks: ${checks} passed, ${failures.length} failed`);
for (const failure of failures) console.log(' ✗', failure);
process.exit(failures.length ? 1 : 0);
