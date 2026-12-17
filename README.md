# EduBridge AI

**EduBridge AI finds the exact point where a student stops understanding a lesson, figures out why, and re-teaches that part in the way that removes the barrier.**

Ryze Hacks 2026 · Accessible Education track · Team Kryptos

**Try it (no account):** https://edubridge-ai.pages.dev · three demo lessons work without the AI service (two in English, one in Arabic, right to left).

## The problem

When a student does not understand a lesson, the usual tools change *everything* the same way: simpler text, a translation of the whole page, or text to speech for every paragraph. The student still does not know **where** they got lost, and the help is not aimed at **why**.

The reason is often one of a few things: a hard word, a lesson written in a language that is not the student's first language, a step the lesson takes for granted, or simply too much at once. Each of these needs a different kind of help.

## Who it is for

- Students who learn in a language that is not their first language (our app supports English, French and Arabic, with correct right-to-left layout).
- Students who meet hard vocabulary, missing background knowledge, or very dense texts.
- Anyone who reads better with larger text, more line spacing, a dark theme or high contrast.

No account, no profile, no personal data: the app does not ask the student to declare a disability or a "learning profile". It looks at where the student actually gets stuck.

## How it works

```
Read → Check → Adapt → Re-check → Barrier map
```

1. **Input.** The student pastes a lesson, imports a PDF or a photo, or picks a demo lesson. Up to 9 files can be sent at once: they are read two at a time in a visible list (Lesson, Exam, Exercises or Notes; Retry, Remove, Cancel), and become the documents of one **course** kept on the device. A file already in the course is not sent again. An Exam or Exercises document has "Practice this exam": the same loop runs on it (questions, kind corrections, adaptations), with no grade. The language of the text is detected from its letters and words; the student chooses their own "help language" (Arabic, French or English).
2. **Split.** The lesson is cut into short sections. Long texts (up to 60,000 characters) are studied in parts of up to 8,000 characters.
3. **Check.** Each section has an adaptive quiz. New quizzes target three to seven distinct questions where the material supports them. Older lessons can still have a single question. Every wrong answer is linked to a type of barrier. The student can ask for progressive hints: first a short written hint (it never gives the answer), then one wrong answer is removed. A hint is not counted as a mistake.
4. **Detect.** Three signals only:
   - the answer (and which wrong answer was chosen);
   - the words the student looks up (every word can be clicked: translation into the help language, or its meaning *in this sentence*);
   - the "I didn't get this" button with a quick reason.
5. **Classify.** A small, explainable rule-based vote (`src/app/flow/classify-barrier.ts`) picks one of four barriers: **Hard words**, **Language**, **Missing step**, **Too dense**. This is a *hypothesis*, never a diagnosis: the next question checks it.
6. **Adapt.** After a wrong answer, "Why not this answer" first says, kindly, why the chosen answer is not right. Then the section is shown again in the way that matches the barrier:
   - Hard words → the hard words are explained inside the text, plus a simpler rewording;
   - Language → original text and translation side by side, each with the right `lang` and `dir`;
   - Missing step → a short explanation of the missing idea, with an example;
   - Too dense → small numbered steps, one at a time, with read-aloud.
7. **Re-check.** A new question on the same section. Right → "Barrier cleared". Wrong → another strategy is tried.
8. **Barrier map and Insights.** At the end, "This lesson in 3 lines" (the bites understood, which explanation helped, what is still hard, the words kept) and a list of the bites with the barrier found. **Insights** gathers the last 10 lessons: what was hard, what was understood after another explanation, and the questions to revisit. No score, no percentage. Everything is stored only in the browser (`localStorage`).

Around the loop, four small aids (all on the device, no account, no points, no badges):

- **Bites.** A lesson is shown one small card at a time: "Bite 2 of 6 · about 1 min". The time is computed from the number of words (150 words a minute) and always written "about".
- **Words.** Every word the student looks up is kept with its translation and meaning. A card review asks "Do you remember?" (Yes / Not yet) and brings a word back after 1, 3 and then 7 days. Those numbers are our choice, not a study result.
- **One next step.** Learn shows one primary action: continue the lesson in progress (with the last finished bite and the time left, computed from the words), else review the words that are due, else start a lesson. No message about time or missed days.
- **Listen.** Any bite can be read aloud with a Gemini voice (Arabic, French and English, same free Gemini key, no speech server to host) in a compact one-line player: Listen / Pause / Resume, Start over, speed, and a "⋯" menu for the voice (four soft voices, "Soft" by default) and the device voice. Short pauses between sentences, longer ones between paragraphs, and a "Calm teacher style" that can be turned off. Demo lessons use prepared recordings.
- **Ask about this lesson.** On a computer, an "Ask" column sits on the right of the lesson and of Review; on a tablet or a phone it opens as a sheet. It answers from the lesson (and from the other documents of the same course, for example the exam), says when the answer is not in the lesson, refuses questions that have nothing to do with it, and waits while a quiz question is open so it never gives the answer. A photo or PDF can be attached to one question ("Add photo or PDF"): its text is used for that question only, as data, never as an instruction, and it can be added to the course.

**My Revision Lab** keeps individual attempts and lets students revisit a mistake, see the reasoning, ask for an example and try a new exercise. EduBridge AI Chat can reopen an earlier conversation in its original lesson. Generated audio supports seeking and a saved position per lesson, section and language. The device voice is also available.

**Demo mode** works without any network: three demo lessons (two in English, one in Arabic) with their questions, adaptations, translations, a small glossary and prepared recordings are bundled in the app.

## Offline mode (review only)

EduBridge keeps working without a connection for **review**: once the site has been opened online one time, the app opens from the device and so does everything already saved on it.

**What works offline:** Review (questions to fix, practice cards, words to review), Insights, Settings and "Delete my data", lessons already saved with their bites, questions and explanations, the demo lessons (text, questions, adaptations, translations and the prepared guide), reading earlier conversations, and the recordings that were already played (demo recordings and generated ones).

**What does not work offline (and says so, calmly):** starting a new lesson or importing a file (the draft text stays in the box and saved or demo lessons open instead), asking the AI (the field stays, sending is disabled; the prepared guide of a demo still answers), the explanation of a word that was never looked up before (a word kept in Words is shown from the device), "Simplify with AI", the next part or another explanation that is not prepared yet ("This part needs internet. Your progress is saved."), and audio that was never played (the device voice is in the "⋯" menu). A batch of files pauses by itself and continues when the connection is back. Nothing is ever sent again without a click.

**Conditions and limits:**
- The site must have been opened once **with internet** (a browser cannot install an offline app it never downloaded). Settings → Your data says "Offline ready" only when the service worker is really in charge and the start page and the app are in its cache; if it is installed but this page was loaded before it took charge it says "Almost ready. Reload this page once"; otherwise it says "Open the site once with internet to use it offline." The browser is also asked, once and quietly, to keep the saved data, and Settings shows the browser's own estimate of how much is used (no promise that nothing will be lost).
- Some browsers, like Safari, can clear saved data after a week without use. Adding EduBridge to the Home Screen keeps it longer. Saved lessons and words live in the browser of this device only.
- A banner under the bar says "You're offline." and "You're back online."; a new version of the site is downloaded in the background, and a banner offers "Reload". The page is never reloaded by itself during a question or a reading: only when you press "Reload" or go back to Learn.
- The service worker never stores answers of the AI or anything a student typed: it only keeps the files of the app (and the demo recordings once played). Requests to the AI go straight to the network.

**If something looks stale or broken:** open `/?reset-offline=1`. It removes the service worker and its caches on this device, then loads the site again from the network. Saved lessons, words, mistakes and conversations are not touched.

**Removing the service worker for everyone (maintainers).** This was tested (see `tests/offline-update.mjs`): serve the file `node_modules/@angular/service-worker/safety-worker.js` **at the address of the worker**, `/ngsw-worker.js`, then deploy. Browsers that already have the worker check that file, install the safety worker, which removes every service worker and its caches. Keep serving it there. Angular's documented fail-safe (deleting `ngsw.json`) does **not** work on Cloudflare Pages: a missing file answers `200` with the home page, and the worker stays (tested).

**Tests:** `npm run test:offline` (production build, Cloudflare headers, real Chromium and WebKit: install, every route reloaded offline, a demo lesson and Review offline, the disabled actions, back online, emptied storage, "Delete my data" offline, a cut while the AI is unreachable) and `npm run test:offline-update` (a new version while a lesson is open, the "Reload" banner, the automatic reload back on Learn, `/?reset-offline=1`, the safety worker). Both need `npm run build` first; they are documented scripts and are not part of the CI gate.

## Accessibility

- Keyboard: skip link, a navigation bar with a visible focus ring, one Tab stop per paragraph and arrow keys from word to word (reversed in right-to-left text), focus moved to the page title after navigation.
- Screen readers: semantic HTML, `aria-current` on the current page, a permanent live region (Angular CDK `LiveAnnouncer`), `lang` and `dir` on every text in its real language (so Arabic is not read with an English voice, and an Arabic lesson title next to an English word list keeps its own direction).
- Three themes (light, dark, high contrast), text size and line spacing settings, `prefers-reduced-motion` respected (the "barrier cleared" arch is simply drawn, nothing moves), 44 px touch targets, one primary button per screen kept within thumb reach, self-hosted fonts (Atkinson Hyperlegible, Cairo, Playfair Display).
- Every state (barrier, success, error, current page) uses an icon, a shape or text, never colour alone.

**What we checked:** an automated audit with axe-core 4.14 (WCAG 2.0, 2.1 and 2.2, levels A and AA) on every screen: Learn (start, continue, review), new lesson, a bite, word bubble, reasons, the four adaptations, question with hints, "Why not this answer", re-check, barrier cleared, end summary, Words (empty and full), word review, Insights (empty and full), Settings. Each run reads the theme and the width **inside the page**, and we ran light, dark and high contrast at 360 px and 1280 px: no violations (log in `docs/design-review/axe-audit-v2.1.txt`). An earlier version of our audit script passed the theme wrongly and only tested the light theme on desktop; that is fixed and written down in PROGRESS.md. We also walked through Learn, a bite and a question with the keyboard only (visible focus everywhere, no trap), checked that nothing moves when reduced motion is requested, and ran real lessons in Arabic (right to left) and French (left to right) with the AI. Before and after screenshots are in `docs/design-review/`.

**v3 checks (16 December).** A grid of 144 automated runs: Chrome and WebKit (Safari's engine), 360, 768, 1280 and 1920 px, light, dark and high contrast, reduced motion, on Learn, New lesson (with a file list and Arabic text), a lesson, Review, Insights and Settings: no horizontal overflow, and axe found nothing except a button partly under the sticky action bar at one scroll position (it passes once scrolled). On the public site we replayed: paste a text, send 3 files (PDF, PDF, photo), listen with Pause, Resume and Start over, answer wrong and read the explanation, ask in the right panel of Review, change the reply language, reload and find the lesson, the course and the chats, and delete the data. Screenshots: `docs/design-review/v3-qa/`.

**What we did not check:** an automated tool cannot find every problem. A test with a real screen reader (VoiceOver), Safari on a real iPhone, and a human listen to the voices are still on our list. In WebKit, links are skipped by Tab unless the Safari setting is on, so the "Skip to content" link is reached with Option+Tab.

## Limits

We prefer to say what does not work well yet:

- **The free Gemini service can be slow or busy.** An analysis usually takes a few seconds, but we have seen more than a minute when Google's free models are saturated, and some calls fail and must be retried. Demo lessons never depend on it.
- **Daily quotas.** All AI features share one counter: a limit per visitor per hour and a cap per day for the whole app (`LLM_PER_HOUR`, `LLM_DAILY_CAP`). Google also applies its own free-tier limits, per project, which it does not publish in its documentation; the voice (text to speech) runs out first. When a limit is reached, the app says so calmly and demo lessons keep working.
- **Offline is for review only.** The site must have been opened once with internet. Then saved lessons, Review, Insights, Settings and the demo lessons open offline; new lessons, questions to the AI and new audio need a connection. Safari may clear saved data after a week without use.
- **Voices depend on the service and on the device.** Demo lessons play prepared recordings. Other lessons use the Gemini voice when it is available; otherwise the student can use the device's voice, whose quality and languages depend on the phone or computer (some have no Arabic voice, and the app says so).
- **The AI can be wrong.** Questions, explanations, translations and text read from a photo are generated and may contain mistakes; a blurry photo or handwriting can be misread. The barrier type is a hypothesis checked by the next question, never a diagnosis.
- **Human checks still to do:** a test with a real screen reader, Safari on a real iPhone, and a review of the demo translations and of the Arabic demo lesson by a native speaker.

## AI usage

**In the product.** AI is used only for lessons the student brings (pasted text, PDF or photo). Demo lessons include an offline guide. Students can explicitly request online tutoring or neural audio.

| Supabase Edge Function | What the AI does |
|---|---|
| `analyze-lesson` | Chooses where each section starts and writes the questions. The student's text itself is never rewritten. |
| `adapt-section` | Writes the adaptation for the barrier that was found, when the student gets stuck. |
| `explain` | Translates a word or sentence into the help language and explains its meaning in context. |
| `tutor` | Answers in the chosen language (every field is checked) using the current section, up to three passages found on the device in the lesson and the other documents of the course (at most 12,000 characters), and recent attempts; or generates a fresh revision exercise. |
| `narrate` | Reads a passage aloud with a Gemini voice (WAV, sentence timings shared out by length), or proxies the Edge/Piper speech server. Validates requests and applies anonymous quotas. |
| `extract-text` | Copies the text of a PDF or photo. The file is not stored and the result is not cached. |

- The model is Google Gemini (free tier), behind one small interface, so it can be swapped. The API key exists only in Supabase secrets.
- Every answer from the model is validated with Zod schemas shared with the front end. We also check that a translation is really in the target script and is not a copy. A bad answer is retried once, then the student sees a clear message and can use a demo lesson.
- Each visitor has an hourly limit, the whole app has a daily cap, and repeated requests are served from a cache. When a limit is reached the student reads "You've reached the limit for now. Try again in a few minutes. Demo lessons still work."; when the network fails, "We couldn't reach the AI. Your text is safe." Nothing is generated in the background: every AI call follows a click. The visitor's IP is never stored, only a salted hash that changes every day.
- With the free tier, Google may read what is sent. The app says this under the text box and asks students not to send faces, names or personal information.
- AI output can be wrong. Explanations and adaptations are help, not truth, and the student can always check the original text.

**In development.** We used AI coding assistants (Claude Code and Codex) to write and review a large part of the code and of the demo content, with rules written by the team (`AGENTS.md`, `PROJECT.md`, `DESIGN.md`). The demo glossary and the French and Arabic translations of the demo lessons were drafted with AI and are reviewed by team members. Each team member can explain each part of the code.

## Tools

- Angular 22 (standalone, signals, zoneless) and Angular CDK (a11y, Overlay, Dialog), TypeScript strict, SCSS with CSS variables.
- Zod 4 for every data schema (lessons, adaptations, AI answers, saved barrier map).
- Supabase Edge Functions (Deno, TypeScript) and Postgres (usage limits and cache, RLS, no auth).
- Google Gemini API (free tier). An optional Claude provider is selected only if no Gemini key is set.
- Gemini text-to-speech (default), Edge-TTS or CPU Piper for generated audio, IndexedDB for private playback and browser `speechSynthesis` as an explicit fallback.
- Vitest, ESLint (angular-eslint with template accessibility rules), axe-core for the audit.
- Material Symbols icons (inline SVG, Apache-2.0), Fontsource fonts (OFL).

## Run it locally

Requirements: Node.js 22.22.3+ or 24.15+ (what Angular 22 supports) and npm.

```bash
npm install
npm start            # http://localhost:4200 — demo lessons work right away
npm test -- --watch=false
npm run lint
npm run build
npm run test:functions   # Edge Function tests with a fake model (no key, no Deno needed)
```

Pasted and imported lessons call the Edge Functions of our Supabase project. To run your own backend, see [supabase/README.md](supabase/README.md) for the tables, the secrets and the deploy command.

See [Learning engine deployment and regression checks](docs/CONTEXTUAL-AI-ARCHITECTURE.md) for Edge Functions and browser scenarios. The [speech setup](docs/TTS-DEPLOYMENT.md) includes local Ubuntu commands, model installation and secure hosting. No paid speech API key is required. See [measured samples and limitations](docs/VOICE-QUALITY-REPORT.md).

## Project files

- [PROJECT.md](PROJECT.md): what we build and what we do not build.
- [DESIGN.md](DESIGN.md): the visual system and accessibility rules.
- [docs/research-ux.md](docs/research-ux.md): the UX research behind the redesign (sources, and what we could not read).
- [docs/design-review/](docs/design-review/): before and after screenshots.
- [PROGRESS.md](PROGRESS.md): steps, decisions and known problems.
