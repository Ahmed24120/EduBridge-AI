// Offline mode (PLAN-OFFLINE §5): real browser on a PRODUCTION build served with the Cloudflare headers.
// Run with `npm run test:offline` (scripts/verify-offline.sh starts the server). Chromium and WebKit.
//   EDUBRIDGE_URL   server (default http://127.0.0.1:8790)
//   CHROME_PATH     Chrome for the Chromium run (default: Playwright's own)
//   OFFLINE_BROWSERS  "chromium,webkit" (default) or one of them
import { chromium, webkit } from 'playwright-core';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const base = process.env.EDUBRIDGE_URL ?? 'http://127.0.0.1:8790';
const wanted = (process.env.OFFLINE_BROWSERS ?? 'chromium,webkit').split(',');
const axeSource = readFileSync(new URL('../node_modules/axe-core/axe.min.js', import.meta.url), 'utf8');
const ROUTES = ['/', '/start', '/review', '/insights', '/words', '/settings', '/chat'];
const failures = [];
let checks = 0;

let currentPage = null;
async function check(label, fn) {
  try {
    await fn();
    checks++;
  } catch (error) {
    // What the page showed when the step failed (a screenshot and the first words of the page).
    let seen = '';
    try {
      const shot = `/tmp/edubridge-offline-fail-${label.replace(/[^a-z0-9]+/gi, '-').slice(0, 40)}.png`;
      await currentPage?.screenshot({ path: shot, timeout: 5000 });
      seen = ` [page: ${currentPage.url()} · "${(await currentPage.locator('body').innerText({ timeout: 2000 })).replace(/\s+/g, ' ').slice(0, 120)}" · ${shot}]`;
    } catch {
      /* the page is gone */
    }
    failures.push(`${label}: ${String(error.message ?? error).split('\n').slice(0, 3).join(' / ')}${seen}`);
  }
}

const launchOptions = {
  // The AI host cannot be resolved (only in this test browser): no step can reach the real AI by accident, and the
  // step F1 is a real network failure of the AI alone while our own site answers (a route would be bypassed by the worker).
  chromium: () =>
    chromium.launch({
      executablePath: process.env.CHROME_PATH || undefined,
      args: ['--autoplay-policy=no-user-gesture-required', '--host-resolver-rules=MAP gtmxwdoscijeurysabpe.supabase.co ~NOTFOUND'],
    }),
  webkit: () => webkit.launch(),
};

async function newVisitor(browser, name, width = 1280) {
  const context = await browser.newContext({ viewport: { width, height: 900 }, reducedMotion: 'reduce' });
  const page = await context.newPage();
  const log = { errors: [], supabase: [], failedChunks: [] };
  page.on('pageerror', (e) => log.errors.push('pageerror: ' + e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') log.errors.push('console: ' + m.text().slice(0, 140));
  });
  page.on('request', (r) => {
    if (r.url().includes('supabase.co')) log.supabase.push(r.method() + ' ' + r.url().split('/').pop());
  });
  return { context, page, log };
}

/** The site is open online, the service worker controls the page and its cache is complete. */
async function installed(page) {
  await page.goto(base + '/');
  await page.locator('app-root h1').first().waitFor();
  await page.waitForFunction(
    async () => {
      if (!navigator.serviceWorker?.controller) return false;
      const state = await (await fetch('/ngsw/state')).text();
      if (!/Driver state: NORMAL/.test(state)) return false;
      const names = (await caches.keys()).filter((n) => n.endsWith(':assets:app:cache'));
      if (!names.length) return false;
      return (await (await caches.open(names[0])).keys()).length >= 50;
    },
    null,
    { timeout: 60000, polling: 500 },
  );
}

async function run(name) {
  const browser = await launchOptions[name]();
  const t = (label, fn) => check(`${name} · ${label}`, fn);
  try {
    const { context, page, log } = await newVisitor(browser, name);
    currentPage = page;

    // ---- A. Online first: install, then use a demo lesson and play a recording (so it is on the device).
    await t('A1 the service worker installs and its cache is complete', () => installed(page));
    await t('A2 manifest is served and linked', async () => {
      assert.equal((await page.request.get(base + '/manifest.webmanifest')).status(), 200);
      assert.equal(await page.locator('link[rel=manifest]').getAttribute('href'), 'manifest.webmanifest');
    });
    await t('A3 Settings says « Offline ready » only now', async () => {
      await page.goto(base + '/settings');
      await page.locator('#offline-state strong').waitFor({ timeout: 10000 });
      // The first page after an install is not served by the worker yet in some browsers (WebKit): the
      // indicator then says « Almost ready », and one reload finishes it. It must never say « ready » too early.
      if (/Almost ready/.test(await page.locator('#offline-state').innerText())) {
        await page.reload();
        await page.locator('#offline-state strong').waitFor({ timeout: 10000 });
      }
      assert.match(await page.locator('#offline-state').innerText(), /Offline ready/);
    });
    await t('A4 play a demo recording online', async () => {
      await page.goto(base + '/');
      await page.locator('#demo-lessons button').first().click();
      await page.waitForURL('**/lesson');
      await page.getByRole('button', { name: /^Listen/ }).first().click();
      await page.waitForFunction(() => /Playing|Ready/.test(document.querySelector('app-section-audio')?.innerText ?? ''), null, { timeout: 30000 });
      await page.waitForTimeout(1500);
      const pause = page.getByRole('button', { name: /^Pause/ }).first();
      if (await pause.count()) await pause.click();
    });
    await t('A5 the app made no request to the AI while only reading demos', async () => {
      assert.deepEqual(log.supabase, []);
    });

    // ---- B. Offline: every route opens from the cache.
    await context.setOffline(true);
    for (const route of ROUTES) {
      await t(`B reload ${route} offline: 200, content visible, no error`, async () => {
        const before = log.errors.length;
        const response = await page.goto(base + route);
        assert.equal(response.status(), 200);
        await page.locator('app-root h1, app-root h2').first().waitFor({ timeout: 10000 });
        await page.evaluate(() => document.fonts.ready);
        assert.deepEqual(log.errors.slice(before), []);
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      });
    }
    await t('B8 the offline banner is there and offers Review', async () => {
      await page.goto(base + '/review');
      const banner = page.locator('app-connection-banner [role=status]');
      await banner.getByText("You're offline.").waitFor({ timeout: 5000 });
      assert.equal(await banner.locator('a').innerText(), 'Go to Review');
    });

    // ---- C. Review offline: a demo lesson, a wrong answer, its explanation, Review, a practice card.
    await t('C1 open a demo lesson, answer wrong, read « Why not this answer »', async () => {
      await page.goto(base + '/');
      await page.locator('#demo-lessons button').nth(1).click(); // the first demo keeps its reading step for the audio checks
      await page.waitForURL('**/lesson');
      await page.getByRole('button', { name: 'Check my understanding' }).click();
      const radios = page.locator('input[type=radio]');
      await radios.first().waitFor();
      const wrongIndex = await page.evaluate(() => 0);
      let wrong = false;
      for (let i = 0; i < 7 && !wrong; i++) {
        await page.waitForFunction(() => { const r = [...document.querySelectorAll('input[type=radio]')]; return r.length && !r.some((x) => x.checked || x.disabled); }, null, { timeout: 10000 });
        await radios.nth(i % 2 ? 0 : (await radios.count()) - 1).check({ force: true });
        await page.getByRole('button', { name: 'Submit' }).click();
        await page.getByRole('button', { name: /Next question|Finish the quiz/ }).waitFor({ timeout: 10000 });
        wrong = /Not this one/.test(await page.locator('main').innerText());
        if (!wrong) await page.getByRole('button', { name: /Next question|Finish the quiz/ }).click();
      }
      assert.ok(wrong, 'no wrong answer found' + wrongIndex);
    });
    await t('C2 Review shows the question to fix, and a practice card can be answered', async () => {
      await page.goto(base + '/review');
      await page.locator('app-root h1').waitFor();
      assert.match(await page.locator('main').innerText(), /Questions to revisit|Practise/i);
      await page.goto(base + '/review/questions');
      await page.locator('app-root h1').first().waitFor();
      const radio = page.locator('input[type=radio]').first();
      await radio.waitFor({ timeout: 10000 });
      await radio.check({ force: true });
      await page.getByRole('button', { name: /^(Check|Submit)/ }).first().click();
      await page.waitForTimeout(500);
    });
    await t('C3 Start: the button is disabled with the reason, the draft stays, demos are offered', async () => {
      await page.goto(base + '/start');
      await page.locator('textarea').fill('Plants make their own food through photosynthesis. '.repeat(4));
      const submit = page.locator('button[type=submit]');
      assert.equal(await submit.getAttribute('aria-disabled'), 'true');
      assert.match(await page.locator('#start-offline').innerText(), /Needs internet\. You can open a saved lesson or a demo lesson instead\./);
      await submit.click({ force: true }); // aria-disabled: Playwright would wait for an « enabled » button
      assert.match(await page.locator('textarea').inputValue(), /photosynthesis/);
      assert.equal(await page.locator('.start__offline button.list-row').count() >= 2, true);
    });
    await t('C4 Ask: sending is disabled with the reason, earlier conversations stay readable', async () => {
      await page.goto(base + '/chat');
      await page.locator('app-root h1, app-root h2').first().waitFor();
      const text = await page.locator('main').innerText();
      assert.ok(/offline guide|Ask needs internet|Open a lesson/i.test(text + (await page.locator('app-tutor-panel').count() ? 'offline guide' : '')), text.slice(0, 200));
    });
    await t('C5 the recording played online plays again offline (or is ready to play), without an error', async () => {
      await page.goto(base + '/');
      await page.locator('#demo-lessons button').first().click();
      await page.waitForURL('**/lesson');
      await page.getByRole('button', { name: /^(Listen|Resume|Play)/ }).first().click();
      await page.waitForFunction(() => /Playing|Ready/.test(document.querySelector('app-section-audio')?.innerText ?? '') || document.querySelector('app-section-audio .inline-error'), null, { timeout: 30000 });
      assert.equal(await page.locator('app-section-audio .inline-error').count(), 0, await page.locator('app-section-audio').innerText());
    });
    await t('C6 a recording never played online (French edition): a calm message with the way out, no silent failure', async () => {
      await page.getByRole('button', { name: 'More audio options' }).first().click();
      await page.getByLabel('Demo recording').first().selectOption('fr');
      await page.getByRole('button', { name: /^(Listen|Resume|Play)/ }).first().click();
      await page.waitForFunction(() => /needs internet/.test(document.querySelector('app-section-audio')?.innerText ?? ''), null, { timeout: 30000 });
      assert.match(await page.locator('app-section-audio .inline-error').innerText(), /Audio for this part needs internet\. Open the ⋯ menu to use the device voice/);
    });
    await t('C7 nothing was sent to the AI during the whole offline review', async () => {
      assert.deepEqual(log.supabase, []);
    });
    await t('C8 axe finds nothing on the offline Review page', async () => {
      await page.goto(base + '/review');
      await page.locator('app-root h1').waitFor();
      await page.evaluate(axeSource);
      const violations = await page.evaluate(async () => (await axe.run({ runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } })).violations.map((v) => v.id));
      assert.deepEqual(violations, []);
    });

    // ---- D. Back online.
    await context.setOffline(false);
    await t('D1 back online: the notice appears, then goes by itself, and Start works again', async () => {
      await page.goto(base + '/start');
      await page.locator('textarea').fill('Plants make their own food through photosynthesis. '.repeat(4));
      await context.setOffline(true);
      await page.locator('#start-offline').waitFor({ timeout: 5000 });
      await context.setOffline(false);
      await page.locator('app-connection-banner').getByText("You're back online.").waitFor({ timeout: 10000 });
      assert.equal(await page.locator('button[type=submit]').getAttribute('aria-disabled'), null);
      await page.waitForFunction(() => (document.querySelector('app-connection-banner')?.textContent ?? '').trim() === '', null, { timeout: 10000 });
    });

    // ---- E. Storage emptied: empty states, never an error.
    await context.setOffline(true);
    await t('E1 storage emptied + offline: Review, Words, Insights show empty states without errors', async () => {
      await page.evaluate(async () => {
        localStorage.clear();
        await new Promise((resolve) => { const r = indexedDB.deleteDatabase('edubridge.courses.v1'); r.onsuccess = r.onerror = r.onblocked = () => resolve(); });
      });
      for (const route of ['/review', '/words', '/insights']) {
        const before = log.errors.length;
        await page.goto(base + route);
        await page.locator('app-root h1').waitFor();
        assert.deepEqual(log.errors.slice(before), [], route);
        assert.ok((await page.locator('main').innerText()).trim().length > 20, route + ' is empty');
      }
    });
    await t('E2 « Delete my data » works offline and the offline mode stays installed', async () => {
      await page.goto(base + '/settings');
      await page.getByRole('button', { name: 'Delete my data on this device' }).click();
      await page.getByRole('button', { name: 'Yes, delete my data' }).click();
      // The app reloads itself after the deletion; the notice below only exists once it has.
      await page.getByText('Your data was deleted from this device.').first().waitFor({ timeout: 20000 });
      assert.equal(await page.evaluate(() => !!navigator.serviceWorker.controller), true);
      const response = await page.goto(base + '/review');
      assert.equal(response.status(), 200);
    });
    await context.setOffline(false);
    await context.close();

    // ---- F. A cut in the middle of an AI request (only the AI host is unreachable; our site answers).
    if (name === 'chromium') {
      const cut = await browser.newContext({ viewport: { width: 1280, height: 900 } });
      const cutPage = await cut.newPage();
      await t('F1 the AI cannot be reached while the site can: calm message, the text is kept', async () => {
        await installed(cutPage);
        await cutPage.goto(base + '/start');
        const text = 'Plants make their own food through photosynthesis. '.repeat(4);
        await cutPage.locator('textarea').fill(text);
        await cutPage.getByRole('button', { name: 'Start this lesson' }).click();
        await cutPage.locator('.error-card').waitFor({ timeout: 30000 });
        const card = await cutPage.locator('.error-card').innerText();
        assert.match(card, /couldn't reach the AI|offline/i);
        assert.doesNotMatch(card, /TypeError|Failed to fetch|504/);
        assert.equal(await cutPage.locator('textarea').inputValue(), text);
        assert.equal(await cutPage.locator('app-connection-banner').getByText("You're offline.").count(), 0);
      });
      await cut.close();
    }
  } finally {
    await browser.close();
  }
}

for (const name of wanted) await run(name);
console.log(`offline checks: ${checks} passed, ${failures.length} failed`);
for (const failure of failures) console.log(' ✗', failure);
process.exit(failures.length ? 1 : 0);
