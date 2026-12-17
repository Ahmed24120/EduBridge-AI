# Prompt for Effect Craft — EduBridge AI explainer video (ENGLISH version)

You are a senior motion designer and video editor. Produce ONE professional animated educational video in **English**, about 3:38 long, that explains what EduBridge AI is, how to use it, and how every feature works, using the attached screenshots and the exact script below.

**What EduBridge AI is** (use these facts only): a web app for students that finds the exact point where a lesson stops making sense, figures out why (hard words, language, a missing step, or too much at once), and re-teaches that part in the way that removes the barrier. It works in English, French and Arabic, needs no account, keeps everything on the student's device, and its review part works offline. Built by students (team Kryptos) for Ryze Hacks 2026, Accessible Education track.

**Attached files**
- `images/` — 51 real screenshots (names start with the scene order).
- `shots.json` — for each picture: its size and a "focus" rectangle (x, y, w, h in the picture's pixels) = the part to zoom on or highlight.
- `subtitles/EduBridge-EN.srt` — the subtitle timing.
- `STORYBOARD.md` — the same story with notes for people.

GLOBAL RULES
- Format: 1920x1080, 30 fps, MP4 (H.264), stereo AAC. Length: 3:38 (between 3:30 and 4:00 is acceptable, never above 4:00).
- Use ONLY the pictures in the "images" folder, exactly as they are. They are real screenshots of the real product. Zoom, pan, highlight and annotate them; never redraw the interface; never invent screens, buttons, words or numbers.
- Allowed graphics that are not screenshots: the title cards, thin amber outlines, small arrows, simple icons (Wi-Fi, lock, the four barrier icons), a neutral phone frame, a timeline "1 day · 3 days · 7 days". No stock footage, no mascots, no cartoon characters, no scores, no percentages, no statistics.
- Style: professional, calm, educational motion graphics. Background deep forest green #1B2420 for title cards and transitions; cream #F6F1E4 and white cards for content; amber #F2B544 is the only accent; mint #6FD3AD for success; use coral #E8735A only as decoration. Smooth ease-out motion, 300 to 600 ms, no flashing, no shaking, no sound effects except an optional very soft background pad (no lyrics, at least 18 dB below the voice).
- Every scene has a short title (lower third or top-left, white text on a deep-forest rounded bar). Subtitles are burned in AND delivered as an SRT file; they follow "subtitles/".
- Accessibility: text at least 40 px at 1080p, contrast at least 4.5:1, voice clear and unhurried, no important information only in colour.
- Honesty: say only what the pictures and the script say. The classification of the barrier is a hypothesis checked by the next question, never a diagnosis. Do not claim any score, ranking, or "mastery".

VOICE-OVER
- One warm, calm, clear female or male voice in natural English; unhurried (about 140 words per minute). Read the script exactly; do not add or remove words. Leave a short silence (0.3 s) between scenes.

SCENE-BY-SCENE SCRIPT (follow the timing; each scene lasts exactly the number of seconds shown)

### S0 · Hook — 0:00 to 0:08 (8 s)
- Title on screen: "Where does understanding break?"
- Pictures (in order, equal time): `01-learn-home.png`
  - `01-learn-home.png`: zoom/highlight on x=360, y=85, w=1200, h=362 — Landing: "Every lesson, made readable."
- Animation: Start on a dense page of text (an animated page with 12 lines), one line turns amber, then the page morphs into the Learn screenshot. Slow push-in on the headline "Every lesson, made readable."
- Voice-over: "When a student stops understanding a lesson, most tools change everything. EduBridge AI finds exactly where, and why."

### S1 · Learn — 0:08 to 0:18 (10 s)
- Title on screen: "Start on Learn"
- Pictures (in order, equal time): `02-learn-demo-lessons.png`
  - `02-learn-demo-lessons.png`: zoom/highlight on x=1004, y=730, w=556, h=350 — Three demo lessons that work without the AI (one is Arabic).
- Animation: Zoom to the demo list (focus rectangle). A soft amber outline appears around the Arabic lesson row at the end.
- Voice-over: "Start on Learn: paste your own course, or try a demo lesson that works without the AI. One is even in Arabic."

### S2 · Paste a text — 0:18 to 0:34 (16 s)
- Title on screen: "Paste any text"
- Pictures (in order, equal time): `14-start-empty.png`, `15-start-text-pasted.png`, `16-start-languages.png`
  - `14-start-empty.png`: zoom/highlight on x=160, y=53, w=1600, h=1242 — New lesson: paste a text, or import a PDF or a photo.
  - `15-start-text-pasted.png`: zoom/highlight on x=633, y=470, w=654, h=356 — The text is detected (English) and stays editable.
  - `16-start-languages.png`: zoom/highlight on x=633, y=1012, w=654, h=138 — Text language is detected; My language (Arabic, French or English) is used for translations and explanations.
- Animation: Type-on effect over the text area (do not invent other text: use the text visible in the screenshot). Then zoom to the two language groups and pulse the "My language" chips one by one (English, Français, العربية).
- Voice-over: "Paste any text. The language is detected, and you choose your own language for translations and explanations: Arabic, French or English. The text stays editable, so you can fix it before you start."

### S3 · Import files — 0:34 to 0:52 (18 s)
- Title on screen: "Import PDFs and photos"
- Pictures (in order, equal time): `17-start-file-queue.png`, `18-start-files-ready.png`, `19-start-course-documents.png`
  - `17-start-file-queue.png`: zoom/highlight on x=633, y=461, w=654, h=619 — Up to 9 files at once: type (Lesson / Exam / Exercises / Notes), size, state. Uses 3 of the hourly AI uses.
  - `18-start-files-ready.png`: zoom/highlight on x=633, y=461, w=654, h=587 — Two at a time; each file becomes a document of one course.
  - `19-start-course-documents.png`: zoom/highlight on x=600, y=246, w=720, h=794 — The course keeps all documents on the device; "Practice this exam" turns an exam into questions.
- Animation: Three rows slide in from the right. A progress bar (taken from the screenshot) fills. Then crossfade to the course card and highlight the "Practice this exam" button with an amber ring.
- Voice-over: "Or import PDFs and photos, up to nine at once. Mark each one as lesson, exam, exercises or notes. They are read two at a time and kept together as one course, on your device. An exam can become practice questions."

### S4 · Read, words, listen — 0:52 to 1:14 (22 s)
- Title on screen: "Read in short bites"
- Pictures (in order, equal time): `20-own-lesson-reader.png`, `04-lesson-word-bubble.png`, `05-lesson-simple-view.png`, `06-lesson-player-playing.png`, `07-lesson-player-menu.png`
  - `20-own-lesson-reader.png`: zoom/highlight on x=160, y=53, w=1600, h=1126 — The student's own text became a lesson: bites, hard words, the Ask column (real AI).
  - `04-lesson-word-bubble.png`: zoom/highlight on x=909, y=513, w=249, h=300 — Click any word: translation in the student's language, meaning in this sentence.
  - `05-lesson-simple-view.png`: zoom/highlight on x=525, y=532, w=730, h=48 — View: Original / Simple explanation / Key ideas (prepared for the demo).
  - `06-lesson-player-playing.png`: zoom/highlight on x=525, y=604, w=730, h=134 — Compact player: Listen / Pause / Resume, speed, Start over. Demo recordings are prepared.
  - `07-lesson-player-menu.png`: zoom/highlight on x=525, y=746, w=730, h=224 — The ⋯ menu: recording choice, voice, device voice.
- Animation: Highlight the plan on the left, then the clickable (underlined) words. A cursor clicks "evaporation": the bubble screenshot appears with a gentle scale-in. Then the View chips pulse (Original / Simple explanation / Key ideas), then the player bar fills while a small sound-wave icon animates (only if the viewer allows motion).
- Voice-over: "The lesson is cut into short bites. Click any word to see it in your language, with its meaning in this sentence. Ask for a simpler explanation. Or listen: a soft voice, with pause, resume and speed."

### S5 · Quiz and hint — 1:14 to 1:34 (20 s)
- Title on screen: "A wrong answer is a clue"
- Pictures (in order, equal time): `08-quiz-question.png`, `09-quiz-hint.png`, `10-quiz-why-not.png`
  - `08-quiz-question.png`: zoom/highlight on x=525, y=426, w=730, h=334 — Question 1 of 4: four answers, shuffled; the Ask column waits so it never gives the answer.
  - `09-quiz-hint.png`: zoom/highlight on x=525, y=426, w=730, h=334 — A progressive hint (never the answer). A hint is not a mistake.
  - `10-quiz-why-not.png`: zoom/highlight on x=160, y=-303, w=1600, h=1383 — "Not this one": a kind explanation of why this answer does not fit, and the right answer is marked.
- Animation: Zoom to the four answers. The hint box slides in. A cursor picks the wrong answer: it gets a dashed outline, the right one turns mint, and the grey "Not this one" box slides up. No red flash, no sound.
- Voice-over: "Then check your understanding. A hint helps without giving the answer. A wrong answer is a clue, not a grade: it explains, kindly, why that answer does not fit."

### S6 · Barrier and adaptation — 1:34 to 1:56 (22 s)
- Title on screen: "Find the barrier, remove it"
- Pictures (in order, equal time): `11-adaptation.png`, `12-recheck-question.png`, `13-barrier-cleared.png`
  - `11-adaptation.png`: zoom/highlight on x=160, y=53, w=1600, h=1027 — The barrier (a hypothesis, not a diagnosis) and the part shown another way.
  - `12-recheck-question.png`: zoom/highlight on x=525, y=370, w=730, h=334 — A new question on the same part checks the hypothesis.
  - `13-barrier-cleared.png`: zoom/highlight on x=160, y=53, w=1600, h=1027 — "Barrier cleared": sober, no points, no badge.
- Animation: Draw four small icons in a row (book = hard words, globe = language, puzzle piece = missing step, lines = too dense; same icons as the app badges) and light up the first one. Then the adaptation screenshot: highlighted words glow. Finish on "Barrier cleared" with a calm arc drawn over a bump (600 ms).
- Voice-over: "EduBridge guesses the barrier: hard words, language, a missing step, or too much at once. It shows that part another way, then asks again. When you get it, the barrier is cleared. It is a hypothesis, checked by the next question, never a diagnosis."

### S7 · Ask about this part — 1:56 to 2:16 (20 s)
- Title on screen: "Ask about this part"
- Pictures (in order, equal time): `21-ask-answer.png`, `22-ask-attach-chip.png`, `23-ask-attachment-answer.png`
  - `21-ask-answer.png`: zoom/highlight on x=1320, y=88, w=420, h=976 — A short answer from the lesson, with the sentence that proves it ("From the lesson"); it refuses off-topic questions.
  - `22-ask-attach-chip.png`: zoom/highlight on x=1345, y=1155, w=370, h=156 — A photo or PDF can be attached to ONE question; its text is data, never an instruction.
  - `23-ask-attachment-answer.png`: zoom/highlight on x=1320, y=88, w=420, h=976 — The answer uses the attached worksheet; the file is not kept for the next question.
- Animation: Zoom into the right column. Highlight "From the lesson". Then the chip "Attached: worksheet-photosynthesis.png" pops in, and after the answer a small label "used for this question only" appears (our own caption, not in the screenshot).
- Voice-over: "Ask about this part. The helper answers from your lesson, shows the sentence that proves it, and says when something is not in the lesson. Attach a photo or PDF to a single question: it is data, never an instruction."

### S8 · Arabic, right to left — 2:16 to 2:32 (16 s)
- Title on screen: "Arabic works too"
- Pictures (in order, equal time): `24-ar-lesson-reader.png`, `25-ar-word-bubble.png`, `27-ar-why-not.png`, `28-ar-adaptation.png`, `29-ar-lesson-summary.png`
  - `24-ar-lesson-reader.png`: zoom/highlight on x=160, y=53, w=1600, h=1027 — Arabic lesson: the lesson text, title and words run right to left; the app menu and buttons stay in English.
  - `25-ar-word-bubble.png`: zoom/highlight on x=744, y=749, w=249, h=300 — Every Arabic word is clickable too (meaning in the help language).
  - `27-ar-why-not.png`: zoom/highlight on x=160, y=-180, w=1600, h=1260 — "Not this one": the explanation is in Arabic.
  - `28-ar-adaptation.png`: zoom/highlight on x=160, y=53, w=1600, h=1027 — Adaptation in Arabic (RTL): the part shown another way, with its barrier badge.
  - `29-ar-lesson-summary.png`: zoom/highlight on x=160, y=53, w=1600, h=1027 — End of lesson: "This lesson in 3 lines" (what happened, never a grade) and the barrier map.
- Animation: Quick sequence (about 3 seconds each). Draw a right-to-left arrow above the Arabic text. On the last screenshot highlight "This lesson in 3 lines". NOTE: the app interface itself stays in English by design; only the lesson content is Arabic.
- Voice-over: "Arabic works too, right to left, in the text, the quiz and the explanations. At the end: your lesson in three lines, with no score."

### S9 · Review and Insights — 2:32 to 2:50 (18 s)
- Title on screen: "Everything comes back"
- Pictures (in order, equal time): `30-review-hub.png`, `31-practice-card.png`, `33-words-list.png`, `34-word-card-front.png`, `36-insights.png`
  - `30-review-hub.png`: zoom/highlight on x=160, y=53, w=1600, h=1513 — Review: every wrong answer and every looked-up word comes back after 1, 3 and 7 days.
  - `31-practice-card.png`: zoom/highlight on x=633, y=171, w=654, h=334 — Practice card: answers shuffled again.
  - `33-words-list.png`: zoom/highlight on x=160, y=53, w=1600, h=1027 — Words looked up in lessons, with translation and meaning, kept on this device.
  - `34-word-card-front.png`: zoom/highlight on x=160, y=0, w=1600, h=1080 — "Do you remember?" card.
  - `36-insights.png`: zoom/highlight on x=160, y=53, w=1600, h=1053 — Insights: what was hard, what was understood after another explanation. No score, no percentage.
- Animation: A small timeline "1 day · 3 days · 7 days" drawn under the Review screenshot (our own graphic, three dots). Then quick crossfades. On Insights, highlight the section titles only; never show or invent numbers.
- Voice-over: "Every mistake and every word you looked up comes back after one, three and seven days. Insights shows what was hard and what you got past. Nothing is graded."

### S10 · Settings and privacy — 2:50 to 3:02 (12 s)
- Title on screen: "Comfortable and private"
- Pictures (in order, equal time): `37-settings-light.png`, `40-settings-dark.png`, `41-settings-high-contrast.png`, `38-settings-voice.png`, `43-settings-your-data.png`
  - `37-settings-light.png`: zoom/highlight on x=160, y=53, w=1600, h=1990 — Settings: text size, line spacing, theme, voice, language, your data.
  - `40-settings-dark.png`: zoom/highlight on x=160, y=53, w=1600, h=1990 — Dark theme.
  - `41-settings-high-contrast.png`: zoom/highlight on x=160, y=54, w=1600, h=2002 — High contrast theme (black and white, 2 px borders).
  - `38-settings-voice.png`: zoom/highlight on x=1005, y=394, w=522, h=462 — Voice preview: four soft voices (Soft, Gentle, Warm, Smooth), calm teacher style on or off.
  - `43-settings-your-data.png`: zoom/highlight on x=1005, y=498, w=522, h=84 — "Offline ready" (only when true), storage estimate, "Delete my data on this device".
- Animation: Cut quickly between light, dark and high-contrast screenshots (same layout, so use a wipe). End on "Your data" and highlight the "Delete my data on this device" idea with a calm lock icon (our own graphic).
- Voice-over: "Make it comfortable: text size, spacing and three themes, including high contrast. Everything stays on your device, and you can delete it at any time."

### S11 · Offline — 3:02 to 3:20 (18 s)
- Title on screen: "Works without a connection"
- Pictures (in order, equal time): `44-offline-review.png`, `45-offline-start.png`, `46-offline-demo-lesson.png`, `47-back-online.png`
  - `44-offline-review.png`: zoom/highlight on x=0, y=53, w=1920, h=41 — No connection: the app still opens; Review keeps working.
  - `45-offline-start.png`: zoom/highlight on x=633, y=518, w=654, h=44 — What needs the AI is disabled with the reason; the draft is kept; demos open instead.
  - `46-offline-demo-lesson.png`: zoom/highlight on x=1320, y=126, w=420, h=590 — Offline, the demo lesson and its prepared guide still work ("Online AI needs internet").
  - `47-back-online.png`: zoom/highlight on x=0, y=53, w=1920, h=41 — "You're back online." disappears by itself.
- Animation: Show a Wi-Fi icon (our own graphic) crossing out; the offline banner in the screenshot is highlighted. Then the disabled "Start this lesson" button with its reason highlighted. End with the Wi-Fi icon returning while "You're back online." is highlighted.
- Voice-over: "No connection? What you saved still opens, and Review keeps working. What needs the AI says so, calmly, and nothing is lost. When the connection returns, you are back online."

### S12 · Phone — 3:20 to 3:30 (10 s)
- Title on screen: "And on a phone"
- Pictures (in order, equal time): `48-mobile-learn.png`, `49-mobile-lesson.png`, `50-mobile-ask-sheet.png`, `51-mobile-quiz.png`
  - `48-mobile-learn.png`: zoom/highlight on x=41, y=124, w=308, h=84 — Phone: one column, tab bar at the bottom.
- Animation: Place the phone screenshots inside a simple, neutral phone frame (no brand logo), side by side then one after the other with a gentle slide.
- Voice-over: "On a phone it is the same product: one column, a tab bar, and Ask in a full-screen sheet."

### S13 · Outro — 3:30 to 3:38 (8 s)
- Title on screen: "EduBridge AI"
- Pictures (in order, equal time): `01-learn-home.png`
  - `01-learn-home.png`: zoom/highlight on x=360, y=85, w=1200, h=362 — Landing: "Every lesson, made readable."
- Animation: Reverse of the opening: the amber line returns, the page becomes calm and readable. Fade to the forest-green background with the logo, the tagline and the team name "Kryptos" (Ryze Hacks 2026, Accessible Education).
- Voice-over: "EduBridge AI. Find where a lesson stops making sense, and remove the barrier."

DELIVERABLES
1. `EduBridge-EN.mp4` (1920x1080, 30 fps, 3:38, subtitles burned in).
2. `EduBridge-EN.srt` (the provided file, unchanged unless you retime it; keep the same sentences).
3. A 1280x720 JPG thumbnail: the title "Every lesson, made readable." over the Learn screenshot.

QUALITY CHECKLIST (verify before you finish)
- [ ] Length between 3:30 and 4:00; every scene has its title; subtitles match the voice.
- [ ] No screen, button, word or number appears that is not in the screenshots or the script.
- [ ] No flashing; all text readable; the voice is never covered by music.
- [ ] The classification is described as a hypothesis, and nothing is graded.
