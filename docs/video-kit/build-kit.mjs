// Builds the readable parts of the video kit from story.mjs + shots.json (written by capture.mjs):
//   STORYBOARD.md, PROMPT-EN.md, PROMPT-AR.md, subtitles/*.srt, README.md
//   node docs/video-kit/build-kit.mjs
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { BRAND, SCENES } from './story.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const shots = JSON.parse(readFileSync(join(here, 'shots.json'), 'utf8'));
const byName = new Map(shots.map((s) => [s.file.replace(/^\d+-/, '').replace(/\.png$/, ''), s]));
const TOTAL = SCENES.reduce((n, s) => n + s.seconds, 0);

const mmss = (t) => `${Math.floor(t / 60)}:${String(Math.round(t % 60)).padStart(2, '0')}`;
const srtTime = (t) => {
  const ms = Math.round(t * 1000);
  const p = (n, w = 2) => String(n).padStart(w, '0');
  return `${p(Math.floor(ms / 3600000))}:${p(Math.floor((ms % 3600000) / 60000))}:${p(Math.floor((ms % 60000) / 1000))},${p(ms % 1000, 3)}`;
};
const words = (t) => t.trim().split(/\s+/).length;

// ---- Checks: every shot exists, and the narration fits its scene.
const problems = [];
let at = 0;
const timed = SCENES.map((scene) => {
  const start = at;
  at += scene.seconds;
  const list = scene.shots.map((name) => {
    const shot = byName.get(name);
    if (!shot) problems.push(`scene ${scene.id}: missing screenshot "${name}"`);
    return { name, shot };
  });
  const en = words(scene.en) / scene.seconds;
  const ar = words(scene.ar) / scene.seconds;
  if (en > 2.75) problems.push(`scene ${scene.id}: English too long (${en.toFixed(2)} words/s)`);
  if (ar > 2.5) problems.push(`scene ${scene.id}: Arabic too long (${ar.toFixed(2)} words/s)`);
  return { ...scene, start, end: at, list };
});

// ---- Subtitles: the narration cut into sentences, each shown for a time proportional to its length.
function srt(lang) {
  let n = 0;
  const out = [];
  for (const scene of timed) {
    const sentences = scene[lang].match(/[^.؟!]+[.؟!]?/gu).map((x) => x.trim()).filter(Boolean);
    const total = sentences.reduce((c, x) => c + x.length, 0);
    let t = scene.start + 0.3;
    const span = scene.seconds - 0.6;
    for (const sentence of sentences) {
      const d = (sentence.length / total) * span;
      out.push(`${++n}\n${srtTime(t)} --> ${srtTime(t + d - 0.05)}\n${sentence}\n`);
      t += d;
    }
  }
  return out.join('\n');
}
mkdirSync(join(here, 'subtitles'), { recursive: true });
writeFileSync(join(here, 'subtitles/EduBridge-EN.srt'), srt('en'));
writeFileSync(join(here, 'subtitles/EduBridge-AR.srt'), srt('ar'));

// ---- STORYBOARD.md (both languages, for people).
const focusText = (shot) =>
  shot?.focus ? `focus x=${shot.focus.x} y=${shot.focus.y} w=${shot.focus.w} h=${shot.focus.h}` : 'no focus rectangle (use the whole image)';
let sb = `# EduBridge AI · Storyboard (${mmss(TOTAL)} per language)\n\n`;
sb += `One story, two videos: an **English** one and an **Arabic** one. Same pictures, same timing; only the voice-over, the on-screen titles and the subtitles change.\n\n`;
sb += `Every picture is a real screenshot of the real product (https://edubridge-ai.pages.dev), taken in this order, in one continuous visit (so Review, Words and Insights really show what the earlier scenes made). Desktop shots are 1920 x 1080; phone shots are 390 x 844 at 2x.\n\n`;
sb += `| # | Scene | From | To | Length | Pictures |\n|---|---|---|---|---|---|\n`;
for (const s of timed) sb += `| ${s.id} | ${s.name} | ${mmss(s.start)} | ${mmss(s.end)} | ${s.seconds} s | ${s.list.length} |\n`;
sb += `\n**Rules for the animator** (all scenes):\n- Show each picture exactly as taken. Zoom and highlight, never redraw the interface and never write text that is not in the picture, except the short titles listed below.\n- A "focus rectangle" is in the pixels of the picture: zoom toward it, or draw a soft amber outline (#F2B544, 4 px, rounded) around it.\n- No invented numbers, no scores, no percentages, no stock footage, no mascot or character. The product never gives grades.\n- Calm motion (ease-out, 300 to 600 ms). Nothing flashes. Keep text on screen at least 2 seconds.\n\n`;
for (const s of timed) {
  sb += `---\n\n## ${s.id} · ${s.name} (${mmss(s.start)} – ${mmss(s.end)}, ${s.seconds} s)\n\n`;
  sb += `**What the viewer sees:** ${s.show}\n\n`;
  sb += `**On-screen title:** EN “${s.title.en}” · AR “${s.title.ar}”\n\n`;
  sb += `**Pictures, in order** (each one stays about ${(s.seconds / s.list.length).toFixed(1)} s):\n\n`;
  for (const { name, shot } of s.list) {
    sb += `- \`images/${shot?.file ?? name + '.png'}\` — ${shot?.note ?? ''}  \n  _${focusText(shot)}_\n`;
  }
  sb += `\n**Animation:** ${s.motion}\n\n`;
  sb += `**Voice-over (English):** ${s.en}\n\n`;
  sb += `**Voice-over (Arabic):** ${s.ar}\n\n`;
}
sb += `---\n\n## Brand (from DESIGN.md)\n\n- Name: ${BRAND.name}. Colours: deep forest ${BRAND.colors.forest}, warm cream ${BRAND.colors.cream}, amber ${BRAND.colors.amber} (the only accent), mint ${BRAND.colors.mint}, coral ${BRAND.colors.coral} (decoration only).\n- Fonts: ${BRAND.fonts.titles} for titles, ${BRAND.fonts.body} for text, ${BRAND.fonts.arabic} for Arabic.\n`;
writeFileSync(join(here, 'STORYBOARD.md'), sb);

// ---- The two prompts. Each is self-contained: it carries its own script.
const RULES_EN = `GLOBAL RULES
- Format: 1920x1080, 30 fps, MP4 (H.264), stereo AAC. Length: ${mmss(TOTAL)} (between 3:30 and 4:00 is acceptable, never above 4:00).
- Use ONLY the pictures in the "images" folder, exactly as they are. They are real screenshots of the real product. Zoom, pan, highlight and annotate them; never redraw the interface; never invent screens, buttons, words or numbers.
- Allowed graphics that are not screenshots: the title cards, thin amber outlines, small arrows, simple icons (Wi-Fi, lock, the four barrier icons), a neutral phone frame, a timeline "1 day · 3 days · 7 days". No stock footage, no mascots, no cartoon characters, no scores, no percentages, no statistics.
- Style: professional, calm, educational motion graphics. Background deep forest green #1B2420 for title cards and transitions; cream #F6F1E4 and white cards for content; amber #F2B544 is the only accent; mint #6FD3AD for success; use coral #E8735A only as decoration. Smooth ease-out motion, 300 to 600 ms, no flashing, no shaking, no sound effects except an optional very soft background pad (no lyrics, at least 18 dB below the voice).
- Every scene has a short title (lower third or top-left, white text on a deep-forest rounded bar). Subtitles are burned in AND delivered as an SRT file; they follow "subtitles/".
- Accessibility: text at least 40 px at 1080p, contrast at least 4.5:1, voice clear and unhurried, no important information only in colour.
- Honesty: say only what the pictures and the script say. The classification of the barrier is a hypothesis checked by the next question, never a diagnosis. Do not claim any score, ranking, or "mastery".`;

const RULES_AR = `القواعد العامة
- الصيغة: 1920×1080 و30 إطاراً في الثانية، ملف MP4 (H.264)، صوت AAC ستيريو. المدة: ${mmss(TOTAL)} (بين 3:30 و4:00 مقبولة، ولا تتجاوز 4:00 أبداً).
- استخدم الصور الموجودة في مجلد "images" فقط وكما هي. إنها لقطات شاشة حقيقية للمنتج الحقيقي. كبّرها وحرّكها وأبرز أجزاءها وعلّق عليها، لكن لا تُعِد رسم الواجهة، ولا تخترع شاشات أو أزراراً أو كلمات أو أرقاماً.
- الرسومات المسموح بها غير اللقطات: بطاقات العناوين، ومحيطات كهرمانية رفيعة، وأسهم صغيرة، وأيقونات بسيطة (واي فاي، قفل، أيقونات العوائق الأربعة)، وإطار هاتف محايد، وخط زمني «يوم · 3 أيام · 7 أيام». بلا لقطات جاهزة، ولا شخصيات كرتونية أو تمائم، ولا درجات ولا نسب ولا إحصاءات.
- الأسلوب: رسوم متحركة احترافية هادئة وتعليمية. خلفية أخضر الغابة #1B2420 لبطاقات العناوين والانتقالات؛ والكريمي #F6F1E4 والبطاقات البيضاء للمحتوى؛ والكهرماني #F2B544 هو اللون المميز الوحيد؛ والنعناعي #6FD3AD للنجاح؛ والمرجاني #E8735A للزينة فقط. حركة ناعمة (300 إلى 600 مللي ثانية)، بلا وميض ولا اهتزاز ولا مؤثرات صوتية، ويُسمح بموسيقى خلفية هادئة جداً (بلا كلمات، وأخفض من الصوت بـ18 ديسيبل على الأقل).
- لكل مشهد عنوان قصير (في الأسفل أو أعلى اليمين) بنص أبيض على شريط أخضر غامق مستدير. الترجمة النصية مدمجة في الفيديو ومسلَّمة أيضاً كملف SRT: اتبع ملف "subtitles/".
- لغة الفيديو العربي: كل العناوين والترجمة بالعربية الفصحى المبسطة، واتجاه النص من اليمين إلى اليسار، وخط Cairo. اسم المنتج EduBridge AI يبقى بالحروف اللاتينية. واجهة التطبيق نفسها بالإنجليزية في اللقطات وهذا مقصود، لا تحاول ترجمتها أو إعادة كتابتها.
- إمكانية الوصول: النص لا يقل عن 40 بكسل (عند 1080)، والتباين 4.5:1 على الأقل، والصوت واضح وغير متعجل، ولا معلومة مهمة بالألوان وحدها.
- الصدق: قل فقط ما تقوله الصور والنص. تصنيف العائق تخمين يتحقق منه السؤال التالي وليس تشخيصاً. لا تدّعِ أي درجة أو ترتيب أو «إتقان».`;

function prompt(lang) {
  const en = lang === 'en';
  const head = en
    ? `# Prompt for Effect Craft — EduBridge AI explainer video (ENGLISH version)\n\nYou are a senior motion designer and video editor. Produce ONE professional animated educational video in **English**, about ${mmss(TOTAL)} long, that explains what EduBridge AI is, how to use it, and how every feature works, using the attached screenshots and the exact script below.\n\n**What EduBridge AI is** (use these facts only): a web app for students that finds the exact point where a lesson stops making sense, figures out why (hard words, language, a missing step, or too much at once), and re-teaches that part in the way that removes the barrier. It works in English, French and Arabic, needs no account, keeps everything on the student's device, and its review part works offline. Built by students (team Kryptos) for Ryze Hacks 2026, Accessible Education track.\n\n**Attached files**\n- \`images/\` — ${shots.length} real screenshots (names start with the scene order).\n- \`shots.json\` — for each picture: its size and a "focus" rectangle (x, y, w, h in the picture's pixels) = the part to zoom on or highlight.\n- \`subtitles/EduBridge-EN.srt\` — the subtitle timing.\n- \`STORYBOARD.md\` — the same story with notes for people.\n\n`
    : `# برومبت لـ Effect Craft — فيديو شرح EduBridge AI (النسخة العربية)\n\nأنت مصمم رسوم متحركة ومونتير محترف. أنتج فيديو تعليمياً متحركاً احترافياً **باللغة العربية** (صوت المعلّق بالعربية الفصحى المبسطة) مدته نحو ${mmss(TOTAL)}، يشرح ما هو EduBridge AI وكيف يُستخدم وكيف تعمل كل ميزة فيه، مستخدماً اللقطات المرفقة والنص الحرفي أدناه.\n\n**ما هو EduBridge AI** (استخدم هذه الحقائق فقط): تطبيق ويب للطلاب يكتشف النقطة الدقيقة التي يتوقف عندها فهم الدرس، ويحدد السبب (كلمات صعبة، أو لغة، أو خطوة ناقصة، أو معلومات كثيرة دفعة واحدة)، ثم يعيد تدريس ذلك الجزء بالطريقة التي تزيل العائق. يعمل بالعربية والفرنسية والإنجليزية، ولا يحتاج حساباً، ويحفظ كل شيء على جهاز الطالب، وجزء المراجعة فيه يعمل دون اتصال. صنعه طلاب (فريق Kryptos) لمسابقة Ryze Hacks 2026، مسار Accessible Education.\n\n**الملفات المرفقة**\n- \`images/\` — ${shots.length} لقطة شاشة حقيقية (يبدأ اسم كل ملف برقم ترتيب المشاهد).\n- \`shots.json\` — لكل صورة: مقاسها ومستطيل «focus» (x وy وw وh بوحدات بكسل الصورة) = الجزء الذي يجب التكبير عليه أو إبرازه.\n- \`subtitles/EduBridge-AR.srt\` — توقيت الترجمة النصية.\n- \`STORYBOARD.md\` — القصة نفسها مع ملاحظات للبشر.\n\n`;
  let body = head + (en ? RULES_EN : RULES_AR) + '\n\n';
  body += en
    ? `VOICE-OVER\n- One warm, calm, clear female or male voice in natural English; unhurried (about 140 words per minute). Read the script exactly; do not add or remove words. Leave a short silence (0.3 s) between scenes.\n\n`
    : `التعليق الصوتي\n- صوت واحد دافئ وهادئ وواضح بالعربية الفصحى المبسطة (يمكن أن يكون أنثوياً أو ذكورياً)، غير متعجل (نحو 120 كلمة في الدقيقة). اقرأ النص حرفياً دون زيادة أو نقصان. اترك صمتاً قصيراً (0.3 ثانية) بين المشاهد. انطق EduBridge AI كما هو بالإنجليزية.\n\n`;
  body += en ? `SCENE-BY-SCENE SCRIPT (follow the timing; each scene lasts exactly the number of seconds shown)\n\n` : `النص مشهداً بمشهد (التزم بالتوقيت؛ كل مشهد يستغرق عدد الثواني المذكور تماماً)\n\n`;
  for (const s of timed) {
    body += en ? `### ${s.id} · ${s.name} — ${mmss(s.start)} to ${mmss(s.end)} (${s.seconds} s)\n` : `### ${s.id} · ${s.name} — من ${mmss(s.start)} إلى ${mmss(s.end)} (${s.seconds} ثانية)\n`;
    body += en ? `- Title on screen: "${s.title.en}"\n- Pictures (in order, equal time): ${s.list.map((x) => '`' + (x.shot?.file ?? x.name) + '`').join(', ')}\n` : `- العنوان على الشاشة: «${s.title.ar}»\n- الصور (بالترتيب وبزمن متساوٍ): ${s.list.map((x) => '`' + (x.shot?.file ?? x.name) + '`').join('، ')}\n`;
    for (const { shot } of s.list) if (shot?.focus) body += `  - \`${shot.file}\`: ${en ? 'zoom/highlight on' : 'كبّر وأبرز'} x=${shot.focus.x}, y=${shot.focus.y}, w=${shot.focus.w}, h=${shot.focus.h}${shot.note ? ' — ' + shot.note : ''}\n`;
    body += en ? `- Animation: ${s.motion}\n- Voice-over: "${s.en}"\n\n` : `- الحركة (بالإنجليزية للمصمم): ${s.motion}\n- التعليق الصوتي: «${s.ar}»\n\n`;
  }
  body += en
    ? `DELIVERABLES\n1. \`EduBridge-EN.mp4\` (1920x1080, 30 fps, ${mmss(TOTAL)}, subtitles burned in).\n2. \`EduBridge-EN.srt\` (the provided file, unchanged unless you retime it; keep the same sentences).\n3. A 1280x720 JPG thumbnail: the title "Every lesson, made readable." over the Learn screenshot.\n\nQUALITY CHECKLIST (verify before you finish)\n- [ ] Length between 3:30 and 4:00; every scene has its title; subtitles match the voice.\n- [ ] No screen, button, word or number appears that is not in the screenshots or the script.\n- [ ] No flashing; all text readable; the voice is never covered by music.\n- [ ] The classification is described as a hypothesis, and nothing is graded.\n`
    : `المخرجات\n1. \`EduBridge-AR.mp4\` (1920×1080، 30 إطاراً، ${mmss(TOTAL)}، الترجمة مدمجة).\n2. \`EduBridge-AR.srt\` (الملف المرفق كما هو، ويجوز إعادة ضبط توقيته مع الإبقاء على الجمل نفسها).\n3. صورة مصغرة JPG بمقاس 1280×720: العنوان «اعرف أين يتوقف الفهم» فوق لقطة Learn.\n\nقائمة التحقق (تأكد منها قبل الانتهاء)\n- [ ] المدة بين 3:30 و4:00؛ لكل مشهد عنوانه؛ الترجمة تطابق الصوت.\n- [ ] لا تظهر شاشة أو زر أو كلمة أو رقم غير موجود في اللقطات أو في النص.\n- [ ] لا وميض؛ كل النصوص مقروءة؛ الموسيقى لا تغطي الصوت.\n- [ ] تصنيف العائق موصوف كتخمين، ولا شيء يُقيَّم بالدرجات.\n- [ ] الاتجاه من اليمين إلى اليسار صحيح في العناوين والترجمة العربية.\n`;
  return body;
}
writeFileSync(join(here, 'PROMPT-EN.md'), prompt('en'));
writeFileSync(join(here, 'PROMPT-AR.md'), prompt('ar'));

console.log(`scenes ${SCENES.length}, total ${mmss(TOTAL)}, shots ${shots.length}`);
if (problems.length) {
  console.log('PROBLEMS:\n - ' + problems.join('\n - '));
  process.exitCode = 1;
}
