// Opt-in live test. Sends only two public demo passages and synthetic answers to Gemini.
const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
const { rmSync, mkdtempSync, writeFileSync } = require('node:fs');

const { tmpdir } = require('node:os');
const { join } = require('node:path');
const PDFDocument = require('pdfkit');
const water = require('../src/assets/demo/water-cycle.json');
const fractions = require('../src/assets/demo/adding-fractions.json');
const root = 'https://edubridge-ai.pages.dev';
if (process.env.RUN_LIVE_AI !== 'yes')
  throw new Error('This uses Gemini quota. Set RUN_LIVE_AI=yes to run.');
const work = mkdtempSync(join(tmpdir(), 'edu-check-'));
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

(async () => {
  await fixture();
  const browser = await chromium.launch({
    executablePath: '/usr/bin/google-chrome',
    headless: true,
  });
  const page = await browser.newPage({ serviceWorkers: 'block' });
  page.setDefaultTimeout(22000);
  const button = (name) => page.getByRole('button', { name, exact: true });
  let lesson;
  const turns = [];
  page.on('response', async (r) => {
    if (!r.url().includes('/functions/v1/') || r.request().method() !== 'POST') return;
    const data = await r.json().catch(() => ({}));
    console.log(r.url().split('/').pop(), r.status(), data.error?.code ?? '');
    if (data.lesson) {
      lesson = data.lesson;
      console.log(
        'sections, banks',
        lesson.sections.map((s) => s.quiz?.length ?? 1),
      );
    }
    if (data.reply) {
      const q = r.request().postDataJSON();
      turns.push(q);
      console.log(
        'reply',
        !!data.reply.answer,
        !!data.reply.example,
        !!q.selectedAnswer,
        q.recentConversationHistory?.length,
      );
    }
  });
  try {
    await page.goto(root + '/start');
    await page.locator('input[type=file]').first().setInputFiles(pdf);
    await page.locator('#source-lesson').waitFor({ timeout: 85000 });
    console.log(await page.locator('#source-lesson option').allTextContents());
    assert.equal(await page.locator('#source-lesson option').count(), 2);
    await button('Start this lesson').click();
    await page
      .locator('.reader')
      .or(page.getByText("We couldn't prepare this lesson right now", { exact: true }))
      .first()
      .waitFor({ timeout: 100000 });
    if (!lesson) throw new Error('analysis failed');
    assert(lesson.sections.length >= 2 && lesson.sections.every((s) => s.quiz?.length >= 2));
    await button('Check my understanding').click();
    await page.locator('#question-form').waitFor();
    const wrong = lesson.sections[0].check.options.find(
      (o) => o.id !== lesson.sections[0].check.correctOptionId,
    );
    await page.locator('input[name=answer][value=' + wrong.id + ']').check();
    await button('Submit').click();
    await page.locator('.why-not').waitFor();
    console.log('incorrect response feedback verified');
    await page.getByText('Close lesson', { exact: true }).click();
    await page.getByRole('link', { name: 'Review', exact: true }).click();
    await page.locator('.review-hub__row summary').first().click();
    await button('Ask AI').click();
    await button('Give me an example').click();
    await page.locator('.tutor-turn').first().waitFor({ timeout: 50000 });
    assert.equal(turns[0].selectedAnswer, wrong.text);
    await page.getByText('Previous conversations', { exact: true }).click();
    await page.locator('details > summary').first().click();
    await page.locator('.chat-row button').first().click();
    await page.locator('textarea').fill('Can you explain why?');
    await button('Send question').click();
    await page.locator('.tutor-turn').nth(1).waitFor({ timeout: 50000 });
    assert.equal(turns[1].recentConversationHistory.length, 1);
    await page.reload();
    await page.locator('details > summary').first().click();
    await page.locator('.chat-row button').first().click();
    await page.locator('.tutor-turn').nth(1).waitFor();
    console.log('live course, review and chat PASS');
  } catch (e) {
    console.log(e.name, 'Live lesson check failed');
    process.exitCode = 1;
  } finally {
    await browser.close();
    rmSync(work, { recursive: true, force: true });
  }
})();
