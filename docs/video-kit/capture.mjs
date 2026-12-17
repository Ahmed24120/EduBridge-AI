// Takes every screenshot of the video kit on the REAL site, following the storyboard (STORYBOARD.md), in one
// continuous visit (so what Review, Words and Insights show was really made by the earlier scenes).
//
//   BASE=https://edubridge-ai.pages.dev CHROME_PATH=/path/to/chrome node docs/video-kit/capture.mjs
//   STOP_AFTER=scene3 node docs/video-kit/capture.mjs     (stops after a scene, to debug)
//
// Output: images/NN-name.png and shots.json (file, scene, size, and a "focus" rectangle in image pixels = the part
// the animator should zoom on or highlight). The scenes that need the AI (own lesson, files, Ask) make real calls.
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(here, '../../package.json'));
const { chromium } = require('playwright-core');
const BASE = process.env.BASE ?? 'https://edubridge-ai.pages.dev';
const OUT = join(here, 'images');
const STOP_AFTER = process.env.STOP_AFTER;
const lesson = (id) => JSON.parse(readFileSync(join(here, `../../src/assets/demo/${id}.json`), 'utf8'));
const WATER = lesson('water-cycle');
const AR = lesson('photosynthesis-ar');

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
const shots = [];
let n = 0;
let scene = '';

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || undefined,
  args: ['--autoplay-policy=no-user-gesture-required'],
});
const desktop = await browser.newContext({ viewport: { width: 1920, height: 1080 }, reducedMotion: 'reduce' });
const page = await desktop.newPage();
page.setDefaultTimeout(30000);
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));

/** One screenshot of the viewport + the rectangle of the thing it is about (focus, in image pixels). */
async function shot(name, { focus, note, ctx = page, size = 'desktop' } = {}) {
  await ctx.waitForTimeout(450); // let the short entrance motions end
  const file = `${String(++n).padStart(2, '0')}-${name}.png`;
  await ctx.screenshot({ path: join(OUT, file) });
  let box = null;
  if (focus) {
    const target = typeof focus === 'string' ? ctx.locator(focus).first() : focus;
    const b = await target.boundingBox().catch(() => null);
    if (b) box = { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) };
  }
  const v = ctx.viewportSize();
  shots.push({ file, scene, size, width: v.width, height: v.height, focus: box, note: note ?? '' });
  console.log(file, box ? '' : '(no focus)');
}
const questionsOf = (l) => new Map(l.sections.flatMap((s) => [s.check, ...(s.quiz ?? []), ...s.recheck]).map((q) => [q.prompt.trim(), q]));
/** Chooses an answer of the question on screen (right or the first wrong one) and presses Submit. */
async function answer(l, right) {
  const legend = (await page.locator('fieldset legend').first().innerText()).trim();
  const q = questionsOf(l).get(legend);
  if (!q) throw new Error('unknown question: ' + legend.slice(0, 60));
  const wrong = q.options.find((o) => o.id !== q.correctOptionId && o.barrier) ?? q.options.find((o) => o.id !== q.correctOptionId);
  const id = right ? q.correctOptionId : wrong.id;
  await page.locator(`input[type=radio][value="${id}"]`).check({ force: true });
  return { q, id };
}
const submit = () => page.getByRole('button', { name: 'Submit' }).click();
const next = () => page.getByRole('button', { name: /Next question|Finish the quiz/ }).click();
/** Presses Next question / Finish the quiz and waits until the NEXT question is really on screen (not the old one). */
async function advance() {
  const label = await page.locator('#quiz-label').innerText().catch(() => '');
  const last = (await page.getByRole('button', { name: 'Finish the quiz' }).count()) > 0;
  await next();
  if (!last) await page.waitForFunction((l) => (document.querySelector('#quiz-label')?.textContent ?? '') !== l, label, { timeout: 15000 });
  return last;
}
const done = (s) => STOP_AFTER === s;
const heading = () => page.locator('app-root h1, app-root h2').first().waitFor();

try {
  // ============ Scene 1 · Learn ============
  scene = 'scene1-learn';
  await page.goto(BASE + '/');
  await heading();
  await shot('learn-home', { focus: '.page-header, h1', note: 'Landing: "Every lesson, made readable."' });
  await page.locator('#demo-lessons').scrollIntoViewIfNeeded();
  await page.mouse.move(10, 10);
  await shot('learn-demo-lessons', { focus: '#demo-lessons', note: 'Three demo lessons that work without the AI (one is Arabic).' });
  if (done('scene1')) throw 'stop';

  // ============ Scene 2 · Demo lesson: reading ============
  scene = 'scene2-reading';
  await page.locator('#demo-lessons button').first().click();
  await page.waitForURL('**/lesson');
  await page.getByRole('button', { name: 'Check my understanding' }).waitFor();
  await shot('lesson-reader', { focus: 'app-section-reader, main', note: 'Bite 1 of 4: plan on the left, text in the middle, Ask on the right.' });
  // A word: translation in the help language (Arabic) comes from the offline glossary of the demo.
  const word = page.locator('span.w').filter({ hasText: /^evaporation$/i }).first();
  await word.scrollIntoViewIfNeeded();
  await word.click();
  await page.locator('.bubble').first().waitFor();
  await shot('lesson-word-bubble', { focus: '.bubble', note: 'Click any word: translation in the student\'s language, meaning in this sentence.' });
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: /Simple explanation|Simplify with AI/ }).first().click();
  await page.waitForTimeout(500);
  await shot('lesson-simple-view', { focus: '.reader__view', note: 'View: Original / Simple explanation / Key ideas (prepared for the demo).' });
  await page.getByRole('button', { name: 'Original' }).first().click();
  // Player.
  await page.getByRole('button', { name: /^(Listen|Resume|Play)/ }).first().scrollIntoViewIfNeeded();
  await page.getByRole('button', { name: /^(Listen|Resume|Play)/ }).first().click();
  await page.waitForFunction(() => /Playing|Ready/.test(document.querySelector('app-section-audio')?.innerText ?? ''), null, { timeout: 40000 });
  await page.waitForTimeout(1500);
  await shot('lesson-player-playing', { focus: 'app-section-audio', note: 'Compact player: Listen / Pause / Resume, speed, Start over. Demo recordings are prepared.' });
  const pause = page.getByRole('button', { name: /^Pause/ }).first();
  if (await pause.count()) await pause.click();
  await page.getByRole('button', { name: 'More audio options' }).first().click();
  await shot('lesson-player-menu', { focus: '#audio-menu', note: 'The ⋯ menu: recording choice, voice, device voice.' });
  await page.keyboard.press('Escape');
  if (done('scene2')) throw 'stop';

  // ============ Scene 3 · Quiz, hint, "Why not this answer" ============
  scene = 'scene3-quiz';
  await page.getByRole('button', { name: 'Check my understanding' }).click();
  await page.locator('input[type=radio]').first().waitFor();
  await shot('quiz-question', { focus: 'fieldset', note: 'Question 1 of 4: four answers, shuffled; the Ask column waits so it never gives the answer.' });
  await page.getByRole('button', { name: /Show a hint/ }).click();
  await page.waitForTimeout(300);
  await shot('quiz-hint', { focus: 'fieldset', note: 'A progressive hint (never the answer). A hint is not a mistake.' });
  const picked = await answer(WATER, false);
  await submit();
  await page.getByRole('button', { name: /Next question|Finish the quiz/ }).waitFor();
  await shot('quiz-why-not', { focus: 'main', note: '"Not this one": a kind explanation of why this answer does not fit, and the right answer is marked.' });
  // Answer the remaining questions: one more wrong (another barrier), then right.
  if (await advance()) { /* single question */ } else {
    for (let k = 0; ; k++) {
      await answer(WATER, k !== 0);
      await submit();
      await page.getByRole('button', { name: /Next question|Finish the quiz/ }).waitFor();
      if (await advance()) break;
    }
  }
  await page.waitForTimeout(800);
  if (done('scene3')) throw 'stop';

  // ============ Scene 4 · Adaptation and Barrier cleared ============
  scene = 'scene4-adapt';
  await page.getByRole('heading', { name: /try another way|another way to see it/i }).first().waitFor().catch(() => {});
  await shot('adaptation', { focus: 'main', note: 'The barrier (a hypothesis, not a diagnosis) and the part shown another way.' });
  await page.getByRole('button', { name: /Try again/ }).first().click();
  await page.locator('input[type=radio]').first().waitFor();
  await shot('recheck-question', { focus: 'fieldset', note: 'A new question on the same part checks the hypothesis.' });
  await answer(WATER, true);
  await submit();
  await page.getByText('Barrier cleared').first().waitFor();
  await shot('barrier-cleared', { focus: '.card--success, main', note: '"Barrier cleared": sober, no points, no badge.' });
  if (done('scene4')) throw 'stop';

  // ============ Scene 5 · Own lesson: paste, import files, Ask, attach a photo (REAL AI calls) ============
  scene = 'scene5-own-lesson';
  const TEXT =
    'Plants make their own food through photosynthesis. In the leaves, a green substance called chlorophyll captures energy from sunlight.\n\n' +
    'The plant takes in carbon dioxide from the air through small openings called stomata, and water from the soil through its roots.\n\n' +
    'Using the light energy, the plant turns carbon dioxide and water into glucose, a sugar it uses for energy and growth. Oxygen is released into the air as a by-product.';
  if (!process.env.SKIP_AI) {
    await page.goto(BASE + '/start');
    await heading();
    await shot('start-empty', { focus: '.start__card, main', note: 'New lesson: paste a text, or import a PDF or a photo.' });
    await page.locator('textarea').fill(TEXT);
    await page.locator('#lesson-text').scrollIntoViewIfNeeded();
    await shot('start-text-pasted', { focus: 'textarea', note: 'The text is detected (English) and stays editable.' });
    await page.locator('fieldset', { hasText: 'Text language' }).scrollIntoViewIfNeeded();
    await shot('start-languages', { focus: page.locator('fieldset', { hasText: 'My language' }), note: 'Text language is detected; My language (Arabic, French or English) is used for translations and explanations.' });
    await page.locator('textarea').scrollIntoViewIfNeeded();
    const files = ['lesson-volcanoes.pdf', 'exam-volcanoes.pdf', 'notes-volcanoes.png'].map((f) => join(here, 'assets', f));
    await page.locator('input[type=file][multiple]').setInputFiles(files);
    await page.locator('.queue__row').first().waitFor();
    await page.locator('.queue').scrollIntoViewIfNeeded();
    await shot('start-file-queue', { focus: '.queue', note: 'Up to 9 files at once: type (Lesson / Exam / Exercises / Notes), size, state. Uses 3 of the hourly AI uses.' });
    await page.getByRole('button', { name: /^Read 3 files/ }).click();
    await page.waitForFunction(() => /3 of 3 ready/.test(document.querySelector('#queue-progress')?.textContent ?? ''), null, { timeout: 180000 });
    await shot('start-files-ready', { focus: '.queue', note: 'Two at a time; each file becomes a document of one course.' });
    await page.locator('.course').scrollIntoViewIfNeeded();
    await shot('start-course-documents', { focus: '.course', note: 'The course keeps all documents on the device; "Practice this exam" turns an exam into questions.' });
    await page.locator('textarea').scrollIntoViewIfNeeded();
    await page.getByRole('button', { name: 'Start this lesson' }).click();
    await page.waitForURL('**/lesson', { timeout: 180000 });
    await page.getByRole('button', { name: 'Check my understanding' }).waitFor();
    await shot('own-lesson-reader', { focus: 'app-section-reader, main', note: 'The student\'s own text became a lesson: bites, hard words, the Ask column (real AI).' });
    const dock = page.locator('aside.ask-dock');
    await dock.getByLabel('Reply language').selectOption('en');
    await dock.getByLabel('Ask AI').fill('Why do plants need sunlight?');
    await dock.getByRole('button', { name: 'Send question' }).click();
    await dock.locator('p[lang]').first().waitFor({ timeout: 120000 });
    await shot('ask-answer', { focus: 'aside.ask-dock', note: 'A short answer from the lesson, with the sentence that proves it ("From the lesson"); it refuses off-topic questions.' });
    await dock.locator('.tutor__attach input[type=file]').setInputFiles(join(here, 'assets', 'worksheet-photosynthesis.png'));
    await dock.locator('.tutor__chip').waitFor({ timeout: 120000 });
    await dock.getByLabel('Ask AI').fill('How do I answer exercise 2 of my worksheet?');
    await shot('ask-attach-chip', { focus: dock.locator('.tutor__attach'), note: 'A photo or PDF can be attached to ONE question; its text is data, never an instruction.' });
    const answers = await dock.locator('p[lang]').count();
    await dock.getByRole('button', { name: 'Send question' }).click();
    await page.waitForFunction((c) => document.querySelectorAll('aside.ask-dock p[lang]').length > c, answers, { timeout: 120000 });
    await shot('ask-attachment-answer', { focus: 'aside.ask-dock', note: 'The answer uses the attached worksheet; the file is not kept for the next question.' });
    if (done('scene5')) throw 'stop';
  }

  // ============ Scene 6 · Arabic demo lesson (right to left) ============
  scene = 'scene6-arabic';
  await page.goto(BASE + '/');
  await page.locator('#demo-lessons button').nth(2).click();
  await page.waitForURL('**/lesson');
  await page.getByRole('button', { name: 'Check my understanding' }).waitFor();
  await shot('ar-lesson-reader', { focus: 'main', note: 'Arabic lesson: the lesson text, title and words run right to left; the app menu and buttons stay in English.' });
  const arWord = page.locator('span.w').filter({ hasText: /^(الجذور|البناء)$/ }).first();
  if (await arWord.count()) {
    await arWord.scrollIntoViewIfNeeded();
    await arWord.click();
    await page.locator('.bubble').first().waitFor();
    await shot('ar-word-bubble', { focus: '.bubble', note: 'Every Arabic word is clickable too (meaning in the help language).' });
    await page.keyboard.press('Escape');
  }
  await page.getByRole('button', { name: 'Check my understanding' }).click();
  await page.locator('input[type=radio]').first().waitFor();
  await shot('ar-quiz-question', { focus: 'fieldset', note: 'Quiz in Arabic, right to left.' });
  // Bite 1: all right. Bite 2: one wrong answer to show the Arabic "why not", then right.
  const finishQuiz = async (firstWrong) => {
    for (let i = 0; ; i++) {
      await page.locator('input[type=radio]').first().waitFor();
      await answer(AR, !(firstWrong && i === 0));
      await submit();
      await page.getByRole('button', { name: /Next question|Finish the quiz/ }).waitFor();
      if (firstWrong && i === 0) await shot('ar-why-not', { focus: 'main', note: '"Not this one": the explanation is in Arabic.' });
      if (await advance()) break;
    }
  };
  await finishQuiz(false);
  await page.getByRole('button', { name: /Next bite/ }).click();
  await page.getByRole('button', { name: 'Check my understanding' }).click();
  await finishQuiz(true);
  await page.waitForTimeout(600);
  await shot('ar-adaptation', { focus: 'main', note: 'Adaptation in Arabic (RTL): the part shown another way, with its barrier badge.' });
  await page.getByRole('button', { name: /Try again/ }).first().click();
  await page.locator('input[type=radio]').first().waitFor();
  await answer(AR, true);
  await submit();
  await page.getByText('Barrier cleared').first().waitFor();
  const finish = page.getByRole('button', { name: /Next bite|See|Finish|map/i }).first();
  await finish.click();
  await page.waitForTimeout(800);
  await shot('ar-lesson-summary', { focus: 'main', note: 'End of lesson: "This lesson in 3 lines" (what happened, never a grade) and the barrier map.' });
  if (done('scene6')) throw 'stop';

  // ============ Scene 7 · Review, Words, Insights ============
  scene = 'scene7-review';
  await page.goto(BASE + '/review');
  await heading();
  await shot('review-hub', { focus: 'main', note: 'Review: every wrong answer and every looked-up word comes back after 1, 3 and 7 days.' });
  await page.goto(BASE + '/review/questions');
  await page.locator('input[type=radio]').first().waitFor({ timeout: 15000 }).catch(() => {});
  if (await page.locator('input[type=radio]').count()) {
    const legend = (await page.locator('fieldset legend').first().innerText()).trim();
    const q = questionsOf(WATER).get(legend) ?? questionsOf(AR).get(legend);
    await shot('practice-card', { focus: 'fieldset', note: 'Practice card: answers shuffled again.' });
    if (q) {
      await page.locator(`input[type=radio][value="${q.correctOptionId}"]`).check({ force: true });
      await page.getByRole('button', { name: /^(Check|Submit)/ }).first().click();
      await page.waitForTimeout(600);
      await shot('practice-fixed', { focus: 'main', note: 'Right answer: "Fixed!" (sober, no points).' });
    }
  }
  await page.goto(BASE + '/words');
  await heading();
  await shot('words-list', { focus: 'main', note: 'Words looked up in lessons, with translation and meaning, kept on this device.' });
  await page.goto(BASE + '/words/review');
  await page.getByRole('button', { name: 'Show answer' }).waitFor({ timeout: 15000 }).catch(() => {});
  await shot('word-card-front', { focus: 'main', note: '"Do you remember?" card.' });
  if (await page.getByRole('button', { name: 'Show answer' }).count()) {
    await page.getByRole('button', { name: 'Show answer' }).click();
    await shot('word-card-answer', { focus: 'main', note: 'Answer revealed: Yes, I remember / Not yet.' });
  }
  await page.goto(BASE + '/insights');
  await heading();
  await shot('insights', { focus: 'main', note: 'Insights: what was hard, what was understood after another explanation. No score, no percentage.' });
  if (done('scene7')) throw 'stop';

  // ============ Scene 8 · Settings: themes, text size, voice, your data ============
  scene = 'scene8-settings';
  await page.goto(BASE + '/settings');
  await heading();
  await shot('settings-light', { focus: 'main', note: 'Settings: text size, line spacing, theme, voice, language, your data.' });
  // The four soft voices, really played (this is also the check that every voice works in Settings).
  const voiceSelect = page.locator('.audio-compare select').first();
  const player = page.locator('app-section-audio').first();
  const voiceLog = [];
  for (const voice of (process.env.SKIP_AI ? [] :  ['Achernar', 'Vindemiatrix', 'Sulafat', 'Despina'])) {
    await voiceSelect.selectOption({ value: voice });
    await player.scrollIntoViewIfNeeded();
    await player.getByRole('button', { name: /^(Listen|Resume|Play)/ }).first().click();
    const outcome = await page
      .waitForFunction(() => {
        const box = document.querySelector('app-section-audio');
        if (box?.querySelector('.inline-error')) return 'error: ' + box.querySelector('.inline-error').textContent.trim();
        return /Playing/.test(box?.innerText ?? '') ? 'playing' : false;
      }, null, { timeout: 60000 })
      .then((h) => h.jsonValue())
      .catch(() => 'timeout');
    voiceLog.push(voice + ': ' + outcome);
    if (voice === 'Sulafat') await shot('settings-voice', { focus: player, note: 'Voice preview: four soft voices (Soft, Gentle, Warm, Smooth), calm teacher style on or off.' });
    const pauseBtn = player.getByRole('button', { name: /^Pause/ }).first();
    if (await pauseBtn.count()) await pauseBtn.click();
    await page.waitForTimeout(300);
  }
  console.log('VOICES', voiceLog.join(' | '));
  await voiceSelect.selectOption({ value: '' });
  const slider = page.locator('input[type=range]').first();
  await slider.focus();
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight');
  await shot('settings-text-size', { focus: 'input[type=range]', note: 'Text size and spacing change every reading card at once.' });
  await page.getByRole('button', { name: 'Reset text settings' }).click();
  await page.getByText('Dark', { exact: true }).first().click();
  await page.waitForTimeout(400);
  await shot('settings-dark', { focus: 'main', note: 'Dark theme.' });
  await page.getByText('High contrast', { exact: true }).first().click();
  await page.waitForTimeout(400);
  await shot('settings-high-contrast', { focus: 'main', note: 'High contrast theme (black and white, 2 px borders).' });
  await page.goto(BASE + '/lesson');
  await page.waitForTimeout(800);
  await shot('lesson-high-contrast', { focus: 'main', note: 'The same lesson in high contrast.' });
  await page.goto(BASE + '/settings');
  await page.getByText('Light', { exact: true }).first().click();
  await page.waitForTimeout(400);
  await page.locator('#offline-state').scrollIntoViewIfNeeded();
  await shot('settings-your-data', { focus: '#offline-state', note: '"Offline ready" (only when true), storage estimate, "Delete my data on this device".' });
  if (done('scene8')) throw 'stop';

  // ============ Scene 9 · Offline mode ============
  scene = 'scene9-offline';
  await page.goto(BASE + '/');
  await heading();
  await page.waitForTimeout(5000); // the worker needs a moment after the first install
  await desktop.setOffline(true);
  await page.goto(BASE + '/review');
  await page.locator('app-connection-banner').getByText("You're offline.").waitFor();
  await shot('offline-review', { focus: 'app-connection-banner', note: 'No connection: the app still opens; Review keeps working.' });
  await page.goto(BASE + '/start');
  await page.locator('textarea').fill(TEXT);
  await page.locator('#start-offline').waitFor();
  await page.locator('#start-offline').scrollIntoViewIfNeeded();
  await shot('offline-start', { focus: '#start-offline', note: 'What needs the AI is disabled with the reason; the draft is kept; demos open instead.' });
  await page.goto(BASE + '/');
  await page.locator('#demo-lessons button').first().click();
  await page.waitForURL('**/lesson');
  await shot('offline-demo-lesson', { focus: 'aside.ask-dock', note: 'Offline, the demo lesson and its prepared guide still work ("Online AI needs internet").' });
  await desktop.setOffline(false);
  await page.locator('app-connection-banner').getByText("You're back online.").waitFor({ timeout: 15000 });
  await shot('back-online', { focus: 'app-connection-banner', note: '"You\'re back online." disappears by itself.' });
  if (done('scene9')) throw 'stop';

  // ============ Scene 10 · Phone (390 x 844) ============
  scene = 'scene10-mobile';
  const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
  const m = await phone.newPage();
  m.setDefaultTimeout(30000);
  await m.goto(BASE + '/');
  await m.locator('h1').first().waitFor();
  await shot('mobile-learn', { ctx: m, size: 'phone', focus: 'h1', note: 'Phone: one column, tab bar at the bottom.' });
  await m.locator('#demo-lessons').scrollIntoViewIfNeeded();
  await m.locator('#demo-lessons button').first().click();
  await m.waitForURL('**/lesson');
  await m.getByRole('button', { name: 'Check my understanding' }).waitFor();
  await shot('mobile-lesson', { ctx: m, size: 'phone', note: 'The lesson on a phone.' });
  await m.getByRole('button', { name: /Ask about this part|Ask AI|Ask/ }).first().click();
  await m.locator('.ask-sheet-panel').waitFor();
  await shot('mobile-ask-sheet', { ctx: m, size: 'phone', note: 'Ask opens as a full-screen sheet (focus trapped, Escape closes).' });
  await m.keyboard.press('Escape');
  await m.getByRole('button', { name: 'Check my understanding' }).click();
  await m.locator('input[type=radio]').first().waitFor();
  await shot('mobile-quiz', { ctx: m, size: 'phone', note: 'Quiz on a phone: large answer cards.' });
  await phone.close();
} catch (e) {
  if (e !== 'stop') {
    await page.screenshot({ path: join(OUT, 'ERROR.png') }).catch(() => {});
    console.error('FAILED in', scene, '\n', e?.message ?? e);
    process.exitCode = 1;
  }
}
writeFileSync(join(here, 'shots.json'), JSON.stringify(shots, null, 2));
console.log('shots:', shots.length, 'page errors:', errors);
await browser.close();
