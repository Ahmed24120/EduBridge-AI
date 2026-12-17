// Step 2 of the FilmCraft video build: the still graphics (frames, titles, captions, labels, slides) as PNG files.
//   node docs/video-kit/filmcraft/graphics.mjs en|ar        → $WORK/gfx/<lang>/*.png
// Chrome only draws these STILL pictures (it handles Arabic letter shaping). All motion, timing, zoom, fades, sound and the
// final MP4 are done by FilmCraft (build.mjs). Colours and fonts come from DESIGN.md.
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SCENES } from '../story.mjs';

export const STEP_OF = { S1: 0, S2: 0, S3: 0, S4: 0, S5: 1, S7: 2, S9: 4 };
export const STEP_OF_SHOT = { adaptation: 2, 'recheck-question': 3, 'barrier-cleared': 3 };
export const stepFor = (sceneId, shotName) => (sceneId === 'S6' ? STEP_OF_SHOT[shotName] ?? 2 : STEP_OF[sceneId] ?? -1);

const lang = process.argv[2];
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../..');
const fonts = path.join(root, 'node_modules/@fontsource');
const WORK = process.env.WORK || path.join(os.homedir(), 'Documents/EduBridge-Video');
const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

const ICON = {
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
  check: '<circle cx="12" cy="12" r="9"/><path d="M8 12.5l3 3 5-6"/>',
  book: '<path d="M12 6C9.5 4.5 6.5 4 3.5 4v14c3 0 6 .5 8.5 2 2.5-1.5 5.5-2 8.5-2V4c-3 0-6 .5-8.5 2zM12 6v14"/>',
  globe: '<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/>',
  puzzle: '<path d="M4 4h6a2 2 0 1 1 4 0h6v6a2 2 0 1 0 0 4v6H4V4z"/>',
  lines: '<path d="M4 6h16M4 10h16M4 14h11M4 18h16"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  wifi: '<path d="M2 9a15 15 0 0 1 20 0M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0M12 19.5v.1"/>',
  wifioff: '<path d="M2 9a15 15 0 0 1 20 0M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0M12 19.5v.1M3 3l18 18"/>',
  arrow: '<path d="M20 12H5M10 6l-6 6 6 6"/>',
};
const svg = (n) => `<svg viewBox="0 0 24 24">${ICON[n]}</svg>`;
export const TAGS = {
  'start-languages': ['globe', 'Your language: Arabic · French · English', 'لغتك: العربية · الفرنسية · الإنجليزية'],
  'start-files-ready': ['info', 'Up to 9 files at once', 'حتى 9 ملفات دفعة واحدة'],
  'lesson-word-bubble': ['book', 'Translation and meaning in context', 'الترجمة والمعنى في السياق'],
  'lesson-player-menu': ['info', 'Soft voices, your own speed', 'أصوات هادئة وبسرعتك'],
  'quiz-hint': ['info', 'A hint, not the answer', 'تلميح وليس الجواب'],
  'quiz-why-not': ['info', 'A clue, not a grade', 'دليل وليس درجة'],
  'barrier-cleared': ['check', 'Barrier cleared', 'زال العائق'],
  'ask-answer': ['book', 'Answers from your lesson', 'الإجابة من درسك'],
  'ask-attachment-answer': ['info', 'Photo used for this question only', 'الصورة لهذا السؤال فقط'],
  'ar-lesson-reader': ['arrow', 'Right to left', 'من اليمين إلى اليسار'],
  'ar-lesson-summary': ['check', 'Your lesson in 3 lines · no score', 'درسك في 3 أسطر · دون درجات'],
  'review-hub': ['info', 'Back after 1 · 3 · 7 days', 'تعود بعد 1 · 3 · 7 أيام'],
  insights: ['info', 'Nothing is graded', 'لا شيء يُقيَّم بالدرجات'],
  'settings-light': ['info', 'Light', 'فاتح'],
  'settings-dark': ['info', 'Dark', 'داكن'],
  'settings-high-contrast': ['info', 'High contrast', 'تباين عالٍ'],
  'settings-voice': ['info', '4 soft voices', '4 أصوات هادئة'],
  'settings-your-data': ['lock', 'Stays on your device', 'يبقى على جهازك'],
  'offline-review': ['wifioff', 'Offline: Review still works', 'دون اتصال: المراجعة تعمل'],
  'offline-start': ['wifioff', 'Needs the AI: it says so, calmly', 'يحتاج الذكاء الاصطناعي: ويوضح ذلك بهدوء'],
  'offline-demo-lesson': ['wifioff', 'Saved lessons still open', 'الدروس المحفوظة تُفتح'],
  'back-online': ['wifi', 'Back online', 'عاد الاتصال'],
};
export const PHONE_LABEL = { 'mobile-learn': ['Learn', 'Learn'], 'mobile-lesson': ['One column', 'عمود واحد'], 'mobile-ask-sheet': ['Ask, full screen', 'المساعد بملء الشاشة'], 'mobile-quiz': ['Quiz', 'الاختبار'] };
export const WIN = { x: 220, y: 100, w: 1480, h: 832, r: 22 };
export const PHONE = { w: 358, h: 749, pad: 11, y: 130, x0: 118, gap: 84, r: 44 };

const T = (en, ar) => (lang === 'ar' ? ar : en);
const STEPS = [T('Read', 'اقرأ'), T('Check', 'اختبر'), T('Adapt', 'كيّف'), T('Re-check', 'أعد'), T('Map', 'الخريطة')];
const BARRIERS = [
  ['book', T('Hard words', 'كلمات صعبة'), T('explained in the text', 'تُشرح داخل النص'), '#FFDEAB', '#5C3D00'],
  ['globe', T('Language', 'اللغة'), T('side by side, in your language', 'جنباً إلى جنب بلغتك'), '#BCFFE1', '#002116'],
  ['puzzle', T('Missing step', 'خطوة ناقصة'), T('a quick step back', 'خطوة إلى الوراء'), '#FFDAD0', '#822715'],
  ['lines', T('Too dense', 'كثافة زائدة'), T('small steps, read aloud', 'خطوات صغيرة بصوت'), '#E0DBCC', '#1B2420'],
];

const rr = (x, y, w, h, r) => `M${x + r} ${y}H${x + w - r}A${r} ${r} 0 0 1 ${x + w} ${y + r}V${y + h - r}A${r} ${r} 0 0 1 ${x + w - r} ${y + h}H${x + r}A${r} ${r} 0 0 1 ${x} ${y + h - r}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z`;

const CSS = `
@font-face{font-family:Playfair;font-weight:700;src:url('file://${fonts}/playfair-display/files/playfair-display-latin-700-normal.woff2')}
@font-face{font-family:Atkinson;font-weight:400;src:url('file://${fonts}/atkinson-hyperlegible/files/atkinson-hyperlegible-latin-400-normal.woff2')}
@font-face{font-family:Atkinson;font-weight:700;src:url('file://${fonts}/atkinson-hyperlegible/files/atkinson-hyperlegible-latin-700-normal.woff2')}
@font-face{font-family:Cairo;font-weight:400;src:url('file://${fonts}/cairo/files/cairo-arabic-400-normal.woff2');unicode-range:U+0600-06FF,U+0750-077F,U+FB50-FDFF,U+FE70-FEFF}
@font-face{font-family:Cairo;font-weight:700;src:url('file://${fonts}/cairo/files/cairo-arabic-700-normal.woff2');unicode-range:U+0600-06FF,U+0750-077F,U+FB50-FDFF,U+FE70-FEFF}
@font-face{font-family:Cairo;font-weight:700;src:url('file://${fonts}/cairo/files/cairo-latin-700-normal.woff2');unicode-range:U+0000-00FF}
:root{--forest:#1B2420;--cream:#F6F1E4;--amber:#F2B544;--mint:#6FD3AD;--muted:#434845}
*{box-sizing:border-box;margin:0}
html,body{width:1920px;height:1080px;overflow:hidden;background:transparent}
body{font-family:Atkinson,Cairo,sans-serif;color:var(--forest)}
body.ar{font-family:Cairo,Atkinson,sans-serif}
.abs{position:absolute}
.bg{left:0;top:0;width:1920px;height:1080px;background:var(--cream);overflow:hidden}
.blob{position:absolute;border-radius:50%}
#brand{left:56px;top:26px;display:flex;align-items:center;gap:14px;font:700 30px Playfair,Georgia,serif}
#brand i{width:44px;height:44px;border-radius:50%;background:var(--forest);display:grid;place-items:center}
#brand svg{width:26px;height:26px}
#title{left:0;right:0;top:18px;text-align:center;font:700 40px Playfair,Georgia,serif}
body.ar #title{font:700 36px/1.1 Cairo,sans-serif;top:10px}
#title small{display:block;font:700 17px Atkinson,sans-serif;letter-spacing:.12em;color:var(--muted);margin-bottom:-4px}
body.ar #title small{font-family:Cairo;letter-spacing:0;direction:ltr}
#stepper{right:56px;top:30px;display:flex;gap:8px}
body.ar #stepper{flex-direction:row-reverse}
.step{padding:7px 14px;border-radius:999px;border:2px solid #737875;font:700 18px Atkinson,Cairo,sans-serif;color:var(--muted)}
.step.on{background:var(--forest);border-color:var(--forest);color:var(--cream)}
.step.on::before{content:'✓ '}
.winring{left:${WIN.x}px;top:${WIN.y}px;width:${WIN.w}px;height:${WIN.h}px;border-radius:${WIN.r}px;box-shadow:0 30px 70px rgb(27 36 32/22%),0 0 0 2px rgb(27 36 32/16%);pointer-events:none}
.tag{display:flex;align-items:center;gap:12px;padding:13px 26px 13px 16px;border-radius:16px;background:var(--forest);color:var(--cream);font:700 28px Atkinson,Cairo,sans-serif;box-shadow:0 10px 30px rgb(0 0 0/30%);position:absolute;bottom:${1080 - (WIN.y + WIN.h) + 26}px}
body.ar .tag{font-family:Cairo,sans-serif;padding:13px 16px 13px 26px}
.tag svg{width:34px;height:34px;stroke:var(--amber);fill:none;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round;flex:none}
#caption{left:0;right:0;top:946px;height:112px;display:flex;justify-content:center;align-items:flex-start}
#caption div{max-width:1680px;padding:10px 28px;border-radius:18px;background:rgb(27 36 32/94%);color:var(--cream);font:700 34px/1.28 Atkinson,Cairo,sans-serif;text-align:center}
body.ar #caption div{font-family:Cairo,sans-serif;font-size:36px;direction:rtl}
.ring{position:absolute;border:6px solid var(--amber);border-radius:16px;box-shadow:0 0 0 4px rgb(246 241 228/80%),0 0 40px 6px rgb(242 181 68/50%)}
#paper{left:380px;top:112px;width:1160px;height:730px;border-radius:26px;background:#FFFCF6;box-shadow:0 30px 70px rgb(27 36 32/22%),0 0 0 2px rgb(27 36 32/14%);padding:50px 70px}
.bar{height:16px;border-radius:8px;background:#CBC6BA;margin-bottom:24px}
.bar.hot{background:var(--amber)}
#q{left:0;right:0;top:868px;text-align:center;font:700 32px Atkinson,Cairo,sans-serif;color:var(--muted)}
#barriers{display:flex;gap:30px;left:150px;top:150px;width:1620px;justify-content:center}
.bcard{width:360px;height:600px;border-radius:30px;padding:36px 30px;display:flex;flex-direction:column;align-items:center;gap:28px;box-shadow:0 16px 44px rgb(27 36 32/16%)}
.bcard svg{width:190px;height:190px;margin-top:30px;stroke:currentColor;fill:none;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}
.bcard span{font:700 40px Atkinson,Cairo,sans-serif;text-align:center}
.bcard em{font:400 26px Atkinson,Cairo,sans-serif;text-align:center;font-style:normal}
#outro{left:0;top:0;width:1920px;height:1080px;background:var(--forest);color:var(--cream);display:grid;place-items:center;text-align:center}
#outro h1{font:700 120px Playfair,Georgia,serif}
#outro p{font:400 46px Atkinson,Cairo,sans-serif;margin-top:22px}
body.ar #outro p{font-family:Cairo,sans-serif}
#outro small{display:block;margin-top:46px;font:700 28px Atkinson,Cairo,sans-serif;color:var(--mint)}
#outro .line{height:10px;width:600px;margin:26px auto 0;border-radius:6px;background:var(--amber)}
.phone{position:absolute;top:${PHONE.y}px;width:${PHONE.w}px;height:${PHONE.h}px;background:#0f1512;border-radius:${PHONE.r}px;box-shadow:0 26px 60px rgb(27 36 32/30%)}
.plabel{position:absolute;top:${PHONE.y + PHONE.h + 24}px;width:${PHONE.w}px;text-align:center;font:700 28px Atkinson,Cairo,sans-serif}
`;

const BG = `<div class="bg abs" style="CLIP">
<div class="blob" style="width:900px;height:900px;left:-250px;top:-300px;background:radial-gradient(circle,rgb(242 181 68/30%),transparent 68%)"></div>
<div class="blob" style="width:1000px;height:1000px;right:-300px;top:-200px;background:radial-gradient(circle,rgb(111 211 173/26%),transparent 68%)"></div>
<div class="blob" style="width:900px;height:900px;left:500px;bottom:-520px;background:radial-gradient(circle,rgb(232 115 90/20%),transparent 68%)"></div></div>`;
const holeClip = (paths) => `clip-path:path(evenodd,'M0 0H1920V1080H0Z ${paths}')`;

function header(sceneId, idx, step) {
  const sc = SCENES.find((s) => s.id === sceneId);
  const n = String(SCENES.indexOf(sc) + 1).padStart(2, '0');
  return `<div id="brand" class="abs"><i><svg viewBox="0 0 24 24" fill="none" stroke="#F2B544" stroke-width="2" stroke-linecap="round"><path d="M3 18h18M5 18V11M19 18V11M5 11c3-5 11-5 14 0"/></svg></i><span>EduBridge AI</span></div>
<div id="title" class="abs"><small>${n} / ${SCENES.length}</small>${sc.title[lang]}</div>
<div id="stepper" class="abs">${STEPS.map((s, i) => `<div class="step${i === step ? ' on' : ''}">${s}</div>`).join('')}</div>`;
}
const page = (body) => `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><style>${CSS}</style></head><body class="${lang}">${body}</body></html>`;

const views = {};
// window chrome: cream frame with a rounded hole where the screenshot shows through
for (const sc of SCENES) {
  const steps = new Set(sc.shots.map((s) => stepFor(sc.id, s)));
  for (const st of steps) {
    if (sc.id === 'S12') {
      const holes = [0, 1, 2, 3].map((i) => rr(PHONE.x0 + i * (PHONE.w + PHONE.gap), PHONE.y, PHONE.w, PHONE.h, PHONE.r)).join(' ');
      const screens = [0, 1, 2, 3].map((i) => rr(PHONE.x0 + i * (PHONE.w + PHONE.gap) + PHONE.pad, PHONE.y + PHONE.pad, PHONE.w - 2 * PHONE.pad, PHONE.h - 2 * PHONE.pad, 34)).join(' ');
      const bez = [0, 1, 2, 3].map((i) => {
        const x = PHONE.x0 + i * (PHONE.w + PHONE.gap);
        const key = sc.shots[i]?.[0];
        return `<div class="phone" style="left:${x}px;clip-path:path(evenodd,'${rr(0, 0, PHONE.w, PHONE.h, PHONE.r)} ${rr(PHONE.pad, PHONE.pad, PHONE.w - 2 * PHONE.pad, PHONE.h - 2 * PHONE.pad, 34)}')"></div>
        <div class="plabel" style="left:${x}px">${T(PHONE_LABEL[sc.shots[i]][0], PHONE_LABEL[sc.shots[i]][1])}</div>`;
      }).join('');
      views[`chrome-${sc.id}-${st}`] = BG.replace('CLIP', holeClip(screens)) + bez + header(sc.id, 0, st);
    } else {
      const hole = rr(WIN.x, WIN.y, WIN.w, WIN.h, WIN.r);
      views[`chrome-${sc.id}-${st}`] = BG.replace('CLIP', holeClip(hole)) + `<div class="winring abs"></div>` + header(sc.id, 0, st);
    }
  }
}
// full-frame variants without a hole (title card, slides)
const bgFull = BG.replace('CLIP', '');
const bars = [96, 100, 92, 100, 84, 100, 98, 70, 100, 94, 100, 88, 100, 62];
for (const hot of [false, true]) {
  views[`slide-paper-${hot ? 1 : 0}`] = bgFull + header('S0', 0, -1) + `<div id="paper" class="abs">${bars.map((w, i) => `<div class="bar${hot && i === 7 ? ' hot' : ''}" style="width:${w}%"></div>`).join('')}</div><div id="q" class="abs">${T('Where did you lose the thread?', 'أين فقدت الخيط؟')}</div>`;
}
for (let n = 0; n <= 4; n++) {
  views[`slide-barriers-${n}`] = bgFull + header('S6', 0, 2) + `<div id="barriers" class="abs">${BARRIERS.map((b, i) => `<div class="bcard" style="background:${b[3]};color:${b[4]};opacity:${i < n ? 1 : 0.28}">${svg(b[0])}<span>${b[1]}</span><em>${b[2]}</em></div>`).join('')}</div>`;
}
views['slide-outro'] = `<div id="outro" class="abs"><div><h1>EduBridge AI</h1><div class="line"></div><p>${T('Find where a lesson stops making sense, and remove the barrier.', 'اعرف أين يتوقف الفهم في درسك، وأزل العائق.')}</p><small>${T('Team Kryptos · Ryze Hacks 2026 · Accessible Education', 'فريق Kryptos · Ryze Hacks 2026 · التعليم الميسَّر')}</small></div></div>`;
// labels on the product
for (const [name, t] of Object.entries(TAGS)) {
  views[`tag-${name}`] = `<div class="tag" style="${lang === 'ar' ? 'right' : 'left'}:${WIN.x + 28}px">${svg(t[0])}<span>${T(t[1], t[2])}</span></div>`;
}
// amber rings (in screenshot space, so they move and zoom with the screenshot)
const shots = JSON.parse(fs.readFileSync(path.join(here, '../shots.json'), 'utf8'));
for (const sh of shots) {
  const f = sh.focus;
  if (sh.size !== 'desktop' || !f || (f.w * f.h) / (1920 * 1080) >= 0.62) continue;
  views[`ring-${sh.file.replace(/^\d+-/, '').replace(/\.png$/, '')}`] = `<div class="ring" style="left:${f.x - 8}px;top:${f.y - 8}px;width:${f.w + 16}px;height:${f.h + 16}px"></div>`;
}
// captions: one picture per sentence of the narration
for (const sc of SCENES) {
  const sentences = sc[lang].match(/[^.!?؟]+[.!?؟]*/g).map((s) => s.trim()).filter(Boolean);
  sentences.forEach((s, k) => { views[`cap-${sc.id}-${k}`] = `<div id="caption" class="abs"><div>${s}</div></div>`; });
}

export { views, page };

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (!['en', 'ar'].includes(lang)) throw new Error('usage: graphics.mjs en|ar');
  const out = path.join(WORK, 'gfx', lang);
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ executablePath: CHROME });
  const pg = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  const tmp = path.join(WORK, 'gfx', `_${lang}.html`);
  let n = 0;
  for (const [name, body] of Object.entries(views)) {
    fs.writeFileSync(tmp, page(body)); // a real file, so the @font-face file:// URLs are allowed
    await pg.goto('file://' + tmp, { waitUntil: 'load' });
    await pg.evaluate(() => document.fonts.ready);
    await pg.screenshot({ path: path.join(out, name + '.png'), omitBackground: true });
    n++;
  }
  await browser.close();
  console.log(`${lang}: ${n} pictures → ${out}`);
}
