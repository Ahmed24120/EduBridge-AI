// Opt-in real synthesis. Sends only the three published samples to the local service.
// No requests to Supabase or a paid model. Requires the optional local Piper voices.
const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
const water = require('../src/assets/demo/water-cycle.json');
const root = 'http://localhost:4200';
const samples = {
  ar: 'تساعدنا الشبكات الحاسوبية على تبادل المعلومات والموارد بين الأجهزة بطريقة منظمة وآمنة.',
  fr: 'Un réseau informatique permet aux appareils de communiquer et de partager des ressources.',
  en: 'A computer network allows connected devices to exchange information and share resources.',
};
async function run() {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
    headless: true,
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 360, height: 820 },
      reducedMotion: 'reduce',
    });
    const sent = [],
      errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('request', (r) => {
      if (r.url().endsWith('/synthesize')) sent.push(r.postDataJSON());
    });
    await page.route('**/functions/v1/**', (r) => r.abort());
    const btn = (name) => page.getByRole('button', { name, exact: true });
    const seek = page.getByLabel('Playback position');
    await page.goto(root);
    await page.evaluate(() =>
      localStorage.setItem(
        'edubridge.voice-settings',
        JSON.stringify({
          provider: 'piper',
          language: 'auto',
          rate: 100,
          voices: {},
          gain: 0,
          pitch: 0,
          playback: 1,
          volume: 1,
          highlight: true,
        }),
      ),
    );
    for (const [language, text] of Object.entries(samples)) {
      const section = {
        ...water.sections[0],
        paragraphs: Array(10).fill(text),
        keyTerms: [],
        adaptations: {},
      };
      const lesson = {
        ...water,
        source: 'pasted',
        id: 'piper-' + language,
        language,
        sections: [section],
      };
      await page.evaluate(
        (l) =>
          localStorage.setItem(
            'edubridge.resume',
            JSON.stringify({
              version: 1,
              lessonId: l.id,
              lesson: l,
              source: l.source,
              sectionIndex: 0,
              entries: [],
              savedAt: Date.now(),
            }),
          ),
        lesson,
      );
      await page.goto(root);
      await btn('Continue').click();
      const before = sent.length;
      await btn('Play').click();
      await btn('Pause').waitFor();
      assert.equal(sent.length, before + 1);
      assert.equal(sent.at(-1).provider, 'piper');
      assert.ok(sent.at(-1).segments.every((s) => s.language === language));
      await seek.fill('35');
      await btn('Pause').click();
      await btn('Resume').waitFor();
      const saved = Number(await seek.inputValue());
      assert.ok(saved >= 34.9 && saved < 36);
      assert.equal(await page.locator('.audio mark').textContent(), text);
      const url = page.url();
      await page.goto(root);
      await page.goto(url);
      await page.reload();
      await btn('Resume').click();
      await btn('Pause').waitFor();
      await btn('Pause').click();
      const restored = Number(await seek.inputValue());
      assert.ok(Math.abs(restored - saved) < 1);
      await btn('Restart').click();
      await btn('Pause').click();
      assert.ok(Number(await seek.inputValue()) < 1);
      assert.equal(sent.length, before + 1);
      console.log({
        language,
        saved,
        restored,
        requests: sent.length - before,
        duration: await seek.getAttribute('max'),
      });
    }
    await page.goto(root + '/settings');
    await page.getByLabel('Speech provider').selectOption('edge');
    await page.getByLabel('Voice · English').selectOption('en-US-JennyNeural');
    await btn('Preview voice').click();
    await btn('Pause').waitFor();
    await btn('Pause').click();
    assert.equal(sent.at(-1).provider, 'edge');
    assert.equal(sent.at(-1).segments[0].text, samples.en);
    assert.deepEqual(errors, []);
    console.log('Online preview OK');
    await page.route('http://127.0.0.1:8765/synthesize', (route) =>
      route.request().postDataJSON().provider === 'edge' ? route.abort() : route.continue(),
    );
    await page.getByLabel('Voice language').selectOption('fr');
    await btn('Preview voice').click();
    await page.getByText(/Piper is ready with a different voice/).waitFor();
    assert.equal(sent.at(-1).provider, 'piper');
    assert.equal(sent.at(-1).segments[0].language, 'fr');
    assert.equal(await btn('Pause').count(), 0);
    await btn('Preview voice').click();
    await btn('Pause').click();
    assert.deepEqual(errors, []);
    console.log('Edge failure, explicit Piper confirmation OK');
  } finally {
    await browser.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
