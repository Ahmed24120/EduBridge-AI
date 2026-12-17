// Makes the two photos used in the video (screenshots of a small page, so no real person's data is involved):
//  - notes-volcanoes.png: imported with the batch of files
//  - worksheet-photosynthesis.png: attached to ONE question in the lesson helper
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright-core');
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
const page = await browser.newPage({ viewport: { width: 760, height: 420 } });
const page1 = `<body style="font:24px Georgia;padding:36px;background:#fffdf6;color:#1b2420"><h2 style="margin:0 0 14px">Notes: volcanoes</h2><p>Magma is melted rock under the ground. When it comes out, we call it lava.</p><p>Gas pressure makes the volcano erupt.</p></body>`;
const page2 = `<body style="font:24px Georgia;padding:36px;background:#fffdf6;color:#1b2420"><h2 style="margin:0 0 14px">Worksheet: photosynthesis</h2><p>Exercise 1. Where does the plant take water from?</p><p>Exercise 2. Name the gas that plants release into the air.</p></body>`;
for (const [name, html] of [['notes-volcanoes.png', page1], ['worksheet-photosynthesis.png', page2]]) {
  await page.setContent(html);
  await page.screenshot({ path: new URL('./assets/' + name, import.meta.url).pathname });
}
await browser.close();
