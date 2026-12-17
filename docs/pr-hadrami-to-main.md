Title: Steps 62-68: glass design, Arabic demo lesson, voice fallback, mobile fixes

## Branch state (17 Dec 2026)
- `hadrami` is 20 commits ahead of `origin/main` (19 work commits + this description) and 0 behind: no merge of `main` was needed, no conflict.
- `main` is at `98b9233`; https://edubridge-ai.pages.dev serves that commit today.
- Latest commits: `a38a41b` docs(progress) step 68 · `7e07e1b` step 68 (demo button, Learn text, lesson header gap) · `eb9a9b0` review pack · `f064947` / `adf8245` / `95c79cf` step 67 (extended glass).

## What changes
- Glass design (steps 62 and 67): glass on the nav, the page headers and the lesson header (flat on phones), Learn hero and step cards (tint without blur). Solid fallback for High contrast, prefers-reduced-transparency and browsers without backdrop-filter. At most 2 blurred surfaces on screen.
- Raised buttons (step 67): amber primary, mint for confirmations ("Next bite", "Yes, I remember"), neutral secondary with a thin outline. Dial sliders and a switch-style checkbox in Settings. Short animations (title words, bridge, sound waves, slow background drift), all off with prefers-reduced-motion.
- Learn (steps 64, 68): hero with the bridge; "Try a demo lesson (no AI needed)" under "Start a lesson", on the first mobile screen; no repeated sentences. Still one amber primary action.
- Lesson (step 68): 16 px between "Close lesson / Ask about this part" and the title (was 0 px on phones and tablets).
- Arabic demo lesson (step 65): RTL, Cairo font, works without AI.
- Voice (step 63, partial): clearer device voice picker, visible "Listen with the device voice" button when the online voice fails, Gemini voice and style in one constant, a script to render the demo audio once.
- Fix: silent audio unlock was blocked by the CSP (now a blob: URL).
- README: public link and a "Limits" section; submission.md: Cloudflare Pages.
- Review pack for an external reviewer: docs/review-pack/.

## What does NOT change
Routes, stored data, server function logic. Existing tests were updated only where the expected result changed on purpose (for example the mint "Yes, I remember" button, the blob: unlock, 3 demo lessons instead of 2); none was removed or weakened.

## Checks (run on 17 Dec 2026 at `a38a41b`, Windows, Node 24.15)
| Command | Result |
|---|---|
| `npm run lint` | All files pass linting |
| `npm test -- --watch=false` | 47 files, 396 tests passed |
| `npm run test:functions` | 10 files, 115 tests passed |
| `npm run build` | OK, initial 327.56 kB (87.32 kB compressed) |
| `npm run verify:build` | Verified Angular production output `a38a41b` |
| `npm run test:browser` (Chrome) | Release, assets, CSP, routes and refresh verified; 51 checks, 0 failures; EN/AR/FR recordings: pause, reload, resume, start over verified |

Also, earlier on this branch: axe 0 violations on 11 screens x 3 themes x 390/1440 (step 67) and on Learn and both lessons after step 68 (24 runs). Not re-run today: `npm run test:offline` (last green on 16 Dec). Screenshots: docs/design-review/ and docs/review-pack/.

## Needs the owner's decision
1. Glass, raised buttons on every button and small animations come back, which DESIGN.md v2 had removed (steps 62 and 67).
2. The Arabic demo lesson was written with AI help: keep it in the demo only after a native speaker reads it.

## Not done / human tasks
- Gemini demo audio not rendered (the free voice quota refused all tries on 17 Dec): run `node scripts/render-demo-audio.mjs` after 08:00 Nouakchott, listen, commit.
- `narrate` not redeployed with the new style: `npx supabase functions deploy narrate --project-ref gtmxwdoscijeurysabpe`.
- Screen reader, Safari on a real iPhone, a low-end phone, listening to the voices, human review of the Arabic lesson and FR/AR translations.
- Video and Devpost submission.

## Rollback
Revert the merge commit; CI redeploys the previous version.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
