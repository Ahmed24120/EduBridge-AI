# EduBridge AI · Video kit / حزمة الفيديو

Two videos, 3 to 4 minutes each: one **English**, one **Arabic**. Same pictures and timing; only the voice-over, titles and subtitles change. · فيديوان من 3 إلى 4 دقائق: إنجليزي وعربي، بالصور والتوقيت نفسيهما، ويختلف التعليق والعناوين والترجمة فقط.

## What is in the kit · ما في الحزمة

| File / folder | What it is · ما هو |
|---|---|
| `PROMPT-EN.md` | **The prompt for the English video** (self-contained: rules, voice, scene-by-scene script with picture names and timings). · البرومبت للفيديو الإنجليزي |
| `PROMPT-AR.md` | **The prompt for the Arabic video** (same structure, Arabic script and Arabic rules). · البرومبت للفيديو العربي |
| `images/` | Every screenshot, numbered in story order (real product, real site). Not kept in Git (22 MB): run `capture.mjs` then `pack.sh` to rebuild. · كل اللقطات مرقمة بترتيب القصة (غير محفوظة في Git، تُعاد بـ capture.mjs ثم pack.sh) |
| `shots.json` | For each picture: size, scene, a short note, and a **focus rectangle** (where to zoom or highlight). · لكل صورة مستطيل تركيز |
| `subtitles/EduBridge-EN.srt`, `EduBridge-AR.srt` | Subtitle files with timing. · ملفا الترجمة بالتوقيت |
| `STORYBOARD.md` | The whole story for people: scenes, times, pictures, animation notes, both scripts. · القصة كاملة للبشر |
| `HOW-IT-WORKS.md` | How the product works and how to use it, step by step (English + Arabic), with its honest limits. · شرح المنتج وطريقة استخدامه |
| `assets/` | The sample files used in the screenshots (two PDFs and two photos made for the video, no real person's data). · ملفات العيّنة |

## How to use it with Effect Craft · طريقة الاستعمال

1. Open Effect Craft (connected to Claude). · افتح Effect Craft
2. **English video:** attach `images/`, `shots.json` and `subtitles/EduBridge-EN.srt` (or the whole zip), then paste the full text of `PROMPT-EN.md`. · للفيديو الإنجليزي أرفق الصور وshots.json وملف الترجمة الإنجليزي ثم الصق نص PROMPT-EN.md كاملاً
3. **Arabic video:** do the same in a new conversation with `subtitles/EduBridge-AR.srt` and `PROMPT-AR.md`. · للفيديو العربي كرر ذلك في محادثة جديدة مع ملف الترجمة العربي وPROMPT-AR.md
4. When the video is ready, tick the checklist at the end of the prompt (length, titles, subtitles, nothing invented). If something is wrong, answer with the scene id (for example "S6: the barrier icons are too small"). · عند الانتهاء راجع قائمة التحقق، وإن وُجد خطأ فاذكر رقم المشهد

Total length of the story: **3:38** (14 scenes, S0 to S13). Limit given to the tool: never above 4:00.

## If the product changes · إن تغيّر المنتج

Everything is regenerated from three source files, never edited by hand:

```bash
# 1. the pictures (real site; scenes 5 to 7 make real AI calls, so wait if the hourly limit was reached)
CHROME_PATH=/path/to/chrome node docs/video-kit/capture.mjs
# 2. the storyboard, the two prompts and the subtitles (story.mjs holds the scenes and both scripts)
node docs/video-kit/build-kit.mjs
```

`SKIP_AI=1` skips the scenes that call the AI (own lesson, files, Ask, voices). `STOP_AFTER=scene4` stops after a scene (for debugging).

## What the pictures do and do not show · ما تُظهره الصور وما لا تُظهره

- The interface of the product is in **English** by design; only the lesson contents and the help are Arabic, French or English. The Arabic video says so and does not try to translate the interface.
- The Arabic lesson is a demo lesson (photosynthesis). It was written with the AI and still needs a review by an Arabic speaker (see PROGRESS.md, step 65).
- Not shown (not done or not testable here): Safari on an iPhone, VoiceOver, a human listening to the voices.

## Made with FilmCraft (17 Dec)
The two videos were also built here, with the FilmCraft editor driven from the command line: see `filmcraft/README.md`
(voice, stills, edit, export). Results: `~/Documents/EduBridge-Video/EduBridge-en.mp4` and `EduBridge-ar.mp4` (not in Git). ·
تم أيضاً بناء الفيديوين هنا بمحرّر FilmCraft (الصوت، الصور الثابتة، التركيب، التصدير): انظر `filmcraft/README.md`.
