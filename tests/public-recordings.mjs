// Uses the actual shipped MP3s and a fresh profile. Never sends data to a speech service.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const base = process.env.EDUBRIDGE_URL || 'http://127.0.0.1:8789';
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
});
try {
  const page = await browser.newPage({
    viewport: { width: 360, height: 800 },
    reducedMotion: 'reduce',
  });
  page.setDefaultTimeout(12000);
  const errors = [];
  const files = [];
  page.on('pageerror', (e) => errors.push(e.name));
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.pathname.includes('/functions/v1/')) errors.push(url.pathname);
    if (url.pathname.startsWith('/demo-audio/')) files.push(url.pathname);
  });
  const button = (name) => page.getByRole('button', { name, exact: true });
  const edition = page.getByLabel('Demo recording');
  await page.goto(base);
  await page
    .locator('.demo-card')
    .filter({ hasText: /adding fractions/i })
    .click();
  const course = JSON.parse(readFileSync('src/assets/demo/adding-fractions.json', 'utf8'));
  for (const section of course.sections.slice(0, 2)) {
    await button('Check my understanding').click();
    for (const [i, q] of section.quiz.entries()) {
      await page.locator('input[name=answer][value=' + q.correctOptionId + ']').check();
      await button('Submit').click();
      await button(i === section.quiz.length - 1 ? 'Finish the quiz' : 'Next question').click();
    }
    await button('Next bite').click();
  }
  // v3 compact player: the demo recording language is in the "More audio options" menu.
  const progress = async () =>
    Number(await page.locator('.audio [role=progressbar]').getAttribute('aria-valuenow'));
  const atLeast = (n) =>
    page.waitForFunction(
      (n) => +document.querySelector('.audio [role=progressbar]').getAttribute('aria-valuenow') >= n,
      n,
    );
  for (const language of ['en', 'ar', 'fr']) {
    await button('More audio options').click();
    await edition.selectOption(language);
    await page.getByRole('button', { name: /^(Listen|Resume)$/ }).click();
    await button('Pause').waitFor();
    await page.locator('.audio mark[lang="' + language + '"]').waitFor();
    assert.match(files.at(-1), new RegExp('-' + language + '[.]mp3$'));
    await page.getByLabel('Playback speed').selectOption('2');
    await atLeast(4);
    await button('Pause').click();
    await button('Resume').waitFor();
    const pos = await progress();
    assert(pos >= 4);
    await page.reload();
    await button('More audio options').click();
    await edition.selectOption(language);
    await button('Resume').click();
    await button('Pause').waitFor();
    assert((await progress()) >= pos - 0.5);
    await button('Start over').click();
    await page.waitForFunction(
      () => +document.querySelector('.audio [role=progressbar]').getAttribute('aria-valuenow') < 2,
    );
    await button('Pause').click();
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    console.log(language, 'recording, pause, reload, resume and start over verified');
  }
  assert.equal(files.length, 3);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
