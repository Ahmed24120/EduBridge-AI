// Browser regression with isolated storage and no calls to hosted services.
// Dependencies and invocation are documented in docs/CONTEXTUAL-AI-ARCHITECTURE.md.
const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
const { readFileSync, mkdtempSync, writeFileSync } = require('node:fs');
const { execFileSync } = require('node:child_process');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const PDFDocument = require('pdfkit');
const water = require('../src/assets/demo/water-cycle.json');
const fractions = require('../src/assets/demo/adding-fractions.json');
const root = process.env.EDUBRIDGE_URL || 'http://localhost:4200';
const work = mkdtempSync(join(tmpdir(), 'edu-check-'));
const audio = join(work, 'clock.mp3');
try {
  execFileSync('ffmpeg', [
    '-loglevel',
    'error',
    '-f',
    'lavfi',
    '-i',
    'anullsrc=r=24000:cl=mono',
    '-t',
    '45',
    '-b:a',
    '48k',
    audio,
  ]);
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
  // No ffmpeg on this machine (Windows): the same 45 s of silence, encoded with the dev dependency lamejs.
  const encode = `import { Mp3Encoder } from '@breezystack/lamejs'; import { writeFileSync } from 'node:fs';
    const e = new Mp3Encoder(1, 24000, 48); const pcm = new Int16Array(24000 * 45); const parts = [];
    for (let i = 0; i < pcm.length; i += 1152) parts.push(e.encodeBuffer(pcm.subarray(i, i + 1152)));
    parts.push(e.flush()); writeFileSync(process.argv[1], Buffer.concat(parts.map((p) => Buffer.from(p))));`;
  execFileSync(process.execPath, ['--input-type=module', '-e', encode, audio], { cwd: join(__dirname, '..') });
}
// Gemini (the default voice) answers with WAV: 45 s of 24 kHz mono 16-bit silence.
const wave = join(work, 'clock.wav');
{
  const data = 45 * 48000;
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + data, 4);
  header.write('WAVEfmt ', 8);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(24000, 24);
  header.writeUInt32LE(48000, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(data, 40);
  writeFileSync(wave, Buffer.concat([header, Buffer.alloc(data)]));
}
const pdf = join(work, 'lessons.pdf');
async function fixture() {
  const doc = new PDFDocument({ autoFirstPage: false });
  const chunks = [];
  doc.on('data', (chunk) => chunks.push(chunk));
  const finished = new Promise((resolve) => doc.on('end', resolve));
  for (const lesson of [water, fractions]) {
    doc.addPage({ size: 'A4', margin: 50 });
    doc
      .font('Helvetica-Bold')
      .fontSize(20)
      .text('# ' + lesson.title);
    for (const s of lesson.sections.slice(0, 2)) {
      doc
        .moveDown()
        .fontSize(16)
        .text('## ' + s.title);
      for (const p of s.paragraphs) doc.moveDown(0.6).font('Helvetica').fontSize(12).text(p);
      doc.font('Helvetica-Bold');
    }
  }
  doc.end();
  await finished;
  writeFileSync(pdf, Buffer.concat(chunks));
}
const failures = [];
const errors = [];
let checks = 0;
async function audit(page, label, theme, width) {
  await page.evaluate(() => document.fonts.ready);
  const layout = await page.evaluate(() => [
    document.documentElement.dataset.theme,
    innerWidth,
    document.documentElement.scrollWidth,
  ]);
  assert.deepEqual(layout, [theme, width, width], label + ' overflow ' + layout);
  if (!(await page.evaluate(() => !!window.axe)))
    await page.evaluate(readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8'));
  const violations = await page.evaluate(async () => {
    const result = await window.axe.run({
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
    });
    return result.violations.map((v) => [v.id, v.nodes.map((n) => n.target.join(' ')).slice(0, 3)]);
  });
  if (violations.length) failures.push({ theme, width, label, violations });
  if (theme === 'light')
    await page.screenshot({ path: join(work, label + '-' + width + '.png'), fullPage: true });
  checks++;
}
async function run(browser, theme, width) {
  // The service worker (offline mode) is tested by tests/offline.mjs; here the network is simulated with page.route, which a worker would bypass.
  const page = await browser.newPage({ viewport: { width, height: 860 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
  page.setDefaultTimeout(15000);
  page.on('pageerror', (e) => errors.push(e.message));
  const tutorRequests = [];
  const languages = [];
  let source;
  const extracted = execFileSync('pdftotext', [pdf, '-'], { encoding: 'utf8' })
    .split('\f')
    .filter((p) => p.trim())
    .map((p, i) => '[[page ' + (i + 1) + ']]\n' + p.trim())
    .join('\n\n');
  async function speech(route, body) {
    if (body.catalog)
      return route.fulfill({
        json: {
          id: body.catalog,
          format: body.catalog === 'edge' ? 'mp3' : 'wav',
          online: body.catalog !== 'piper',
          pitch: body.catalog === 'edge',
          rate: true,
          gain: body.catalog !== 'gemini',
          timing: 'sentence-if-matched',
          version: 'test',
          voices: ['ar', 'fr', 'en'].map((language) => ({
            language,
            id: language + '-demo',
            version: '1',
          })),
        },
      });
    languages.push(body.segments[0].language);
    const mp3 = body.provider === 'edge';
    return route.fulfill({
      path: mp3 ? audio : wave,
      contentType: mp3 ? 'audio/mpeg' : 'audio/wav',
      headers: { 'X-Audio-Cues': '[[0,0,44000]]', 'Access-Control-Expose-Headers': 'X-Audio-Cues' },
    });
  }
  await page.route('http://127.0.0.1:8765/**', (route) => {
    const req = route.request();
    return speech(
      route,
      req.method() === 'GET'
        ? { catalog: new URL(req.url()).searchParams.get('provider') }
        : req.postDataJSON(),
    );
  });
  await page.route('**/functions/v1/**', async (route) => {
    const request = route.request();
    const body = request.postDataJSON();
    const endpoint = request.url().split('/').pop();
    if (endpoint === 'extract-text') {
      assert.ok(Buffer.from(body.data, 'base64').equals(readFileSync(pdf)));
      return route.fulfill({
        json: { extraction: { text: extracted, language: 'en', truncated: false } },
      });
    }
    if (endpoint === 'analyze-lesson') {
      assert.equal(body.bankVersion, 5);
      assert.ok(!body.text.includes('fractions'));
      source = {
        ...water,
        source: 'pasted',
        id: 'pdf-water',
        sections: water.sections.slice(0, 2),
      };
      return route.fulfill({ json: { lesson: source, part: { index: 0, count: 1 } } });
    }
    if (endpoint === 'tutor') {
      tutorRequests.push(body);
      return route.fulfill({
        json: {
          reply: {
            answer:
              tutorRequests.length > 1
                ? 'Heating gives water molecules energy to escape the liquid. The gas they form is invisible.'
                : 'You chose a visible gas. Water vapour itself is invisible. Heat turns liquid water into this gas.',
            example:
              tutorRequests.length > 1
                ? 'A wet shirt dries even when you cannot see vapour.'
                : 'A puddle dries in the sun.',
            sourceReference: 'The Sun heats the water',
            confidence: 'high',
            basedOnCourse: true,
          },
        },
      });
    }
    if (endpoint === 'narrate') {
      return speech(route, body);
    }
    return route.abort();
  });
  await page.addInitScript((t) => {
    localStorage.setItem('edubridge.theme', t);
    localStorage.setItem('edubridge.help-language', 'en');
  }, theme);
  const button = (name) => page.getByRole('button', { name, exact: true });
  const scan = (label) => audit(page, label, theme, width);
  const record = theme === 'light' && width === 360;
  async function capture(name, selector) {
    if (!record) return;
    const target = page.locator(selector).first();
    await target.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    await page.screenshot({ path: join(work, name + '.png') });
  }
  // v3 compact player: Listen → Pause → Resume, Start over, speed; read-only progress bar (no seeking).
  const progress = async () =>
    Number(await page.locator('.audio [role=progressbar]').getAttribute('aria-valuenow'));
  async function playback(lang) {
    await page.getByLabel('Playback speed').selectOption('2');
    await page.getByRole('button', { name: /^(Listen|Resume)$/ }).click();
    await button('Pause').waitFor();
    await page.locator('.audio mark').waitFor();
    await page.waitForFunction(
      () => Number(document.querySelector('.audio [role=progressbar]').getAttribute('aria-valuenow')) >= 4,
    );
    await button('Pause').click();
    await button('Resume').waitFor();
    assert.equal(languages.at(-1), lang);
    const pos = await progress();
    assert.ok(pos >= 4);
    await page.reload();
    await button('Resume').click();
    await button('Pause').waitFor();
    assert.ok((await progress()) >= pos - 0.5);
    await button('Pause').click();
    await button('Resume').waitFor();
    await capture('audio-' + lang, '.audio');
    await button('Start over').click();
    await page.waitForFunction(
      () => Number(document.querySelector('.audio [role=progressbar]').getAttribute('aria-valuenow')) < 2,
    );
    await button('Pause').click();
  }
  await page.goto(root + '/start');
  await page.locator('input[type=file]').first().setInputFiles(pdf);
  await page.locator('#source-lesson').waitFor();
  assert.equal(await page.locator('#source-lesson option').count(), 2);
  await scan('import');
  await capture('document', '#source-lesson');
  await button('Start this lesson').click();
  await page.locator('.reader').waitFor();
  await scan('read');
  if (record) await playback('en');
  await button('Check my understanding').click();
  await page.locator('#question-form').waitFor();
  assert.equal(await page.locator('.option--correct').count(), 0);
  await page.locator('input[name=answer][value=b]').check();
  await button('Submit').click();
  await page.locator('.why-not').waitFor();
  await scan('feedback');
  await capture('answer', '.why-not');
  await button('Next question').click();
  await page.getByText('Question 2 of 4', { exact: true }).waitFor();
  await page.reload();
  await page.getByText('Question 2 of 4', { exact: true }).waitFor();
  await page.locator('.bank-history summary').first().click();
  assert.ok(
    (await page.locator('.bank-history').innerText()).includes('What makes water evaporate?'),
  );
  await page.getByText('Close lesson', { exact: true }).click();
  await page.getByRole('link', { name: 'Review', exact: true }).click();
  await page.locator('.review-hub__row summary').first().click();
  await button('Ask AI').click();
  await button('Give me an example').click();
  await page.getByText('A puddle dries in the sun.').waitFor();
  assert.equal(tutorRequests[0].lessonId, 'pdf-water');
  assert.equal(tutorRequests[0].selectedAnswer, water.sections[0].check.options[1].text);
  assert.ok(tutorRequests[0].previousExplanation);
  // v3: below 1280px the assistant is a full-screen sheet (modal): close it, focus goes back to « Ask AI ».
  if (width < 1280) {
    await page.locator('[role=dialog]').waitFor();
    await scan('ask-sheet');
    await capture('lab', '.tutor-turn');
    await button('Close').click();
    await page.locator('[role=dialog]').waitFor({ state: 'detached' });
    assert.equal(await page.evaluate(() => document.activeElement?.textContent?.trim()), 'Ask AI');
  } else {
    assert.equal(await page.locator('aside[aria-labelledby=ask-dock-title]').count(), 1);
  }
  if (record) {
    await button('Listen to correction').click();
    await button('Pause').click();
  }
  await scan('revision');
  await page.getByText('Previous conversations', { exact: true }).click();
  await page.locator('details > summary').first().click();
  await page.locator('.chat-row button').first().click();
  await page.locator('.tutor-turn').first().waitFor();
  await page.locator('.chat-row button[aria-pressed="true"]').waitFor();
  await page.locator('textarea').fill('Can you explain why?');
  await button('Send question').click();
  await page.locator('.tutor-turn').nth(1).waitFor();
  assert.equal(tutorRequests[1].recentConversationHistory.length, 1);
  await page.reload();
  await page.locator('details > summary').first().click();
  await page.locator('.chat-row button').first().click();
  await page.locator('.tutor-turn').nth(1).waitFor();
  if (record) {
    await button('Listen to AI reply').last().click();
    await button('Pause').click();
  }
  await scan('chat');
  await capture('followup', '[role=log]');
  for (const lang of ['ar', 'fr']) {
    const translated = water.sections[0].adaptations.LANGUAGE.translations.find(
      (t) => t.lang === lang,
    );
    const section = {
      ...water.sections[0],
      title: lang === 'ar' ? 'التبخر' : 'Évaporation',
      paragraphs: translated.paragraphs,
      keyTerms: [],
      adaptations: {},
    };
    const lesson = {
      ...source,
      id: 'translated-' + lang,
      language: lang,
      title: section.title,
      sections: [section],
    };
    await page.evaluate(
      (l) =>
        localStorage.setItem(
          'edubridge.resume',
          JSON.stringify({
            version: 1,
            lessonId: l.id,
            source: 'pasted',
            lesson: l,
            sectionIndex: 0,
            entries: [],
            savedAt: Date.now(),
          }),
        ),
      lesson,
    );
    await page.goto(root);
    await button('Continue').click();
    await page.locator('.reader__text').waitFor();
    assert.equal(
      await page.locator('.reader__text').getAttribute('dir'),
      lang === 'ar' ? 'rtl' : 'ltr',
    );
    await scan('read-' + lang);
    if (record) await playback(lang);
  }
  if (record) assert.deepEqual(languages, ['en', 'en', 'en', 'ar', 'fr']);
  await page.goto(root + '/settings');
  // Settings shows the voice and the style next to the sample (v3): default + 4 soft voices.
  await page.waitForFunction(() => document.querySelectorAll('.audio-compare select option').length >= 5);
  await page.getByLabel('Calm teacher style').waitFor();
  await button('More audio options').click();
  await page.locator('#audio-menu').waitFor();
  await scan('voice-settings');
  await page.close();
  console.log(theme, width, 'OK');
}

(async () => {
  await fixture();
  console.log(work);
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
    headless: true,
  });
  try {
    for (const theme of ['light', 'dark', 'high-contrast'])
      for (const width of [360, 1280]) await run(browser, theme, width);
    console.log({ checks, errors, failures: JSON.stringify(failures) });
    assert.deepEqual(errors, []);
    assert.deepEqual(failures, []);
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
