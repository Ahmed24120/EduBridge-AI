# Making the video with FilmCraft

The edit is done by **FilmCraft** (the local video editor on this machine, driven through its command line `filmcraft-cli`).
The pictures are the real screenshots in `docs/video-kit/images/` (made by `../capture.mjs`); the story, text and timing come
from `../story.mjs`. Nothing here is a render of fake screens, and no key is stored in the repo.

| Step | Command | What it does |
|---|---|---|
| 1. voice | `node docs/video-kit/filmcraft/voice.mjs en` (then `ar`) | One WAV per scene from the app's own soft **Gemini** voice (`narrate`, default "Soft"). No Microsoft voice. It waits and retries when the app's AI limit (40 calls/hour) is reached. |
| 2. graphics | `node docs/video-kit/filmcraft/graphics.mjs en` | Still pictures (window frame, title, loop steps, captions, labels, slides) so that Arabic letters are shaped correctly. Chrome draws **stills only**. |
| 3. edit | `node docs/video-kit/filmcraft/build.mjs en` | FilmCraft places the clips, animates the zoom (motion keyframes), cross-dissolves, fades, mixes the narration and exports `~/Documents/EduBridge-Video/EduBridge-en.mp4` (and the editable project `EduBridge-en.fcproj`). |

Work files live in `~/Documents/EduBridge-Video/` (not in Git). `ONLY=S0,S1 node ... build.mjs en --no-export` builds a short test.

Notes learned the hard way
- `filmcraft-cli run` reads a whole script before it answers, so `build.mjs` works in two passes (place clips, then keyframes).
- `effects.setParam` takes sequence time, `effects.setInterpolation` takes time inside the clip; every time is snapped to a frame.
- The FilmCraft MCP server is registered only for the `BankiScope` project folder; the command line works from anywhere.
- To use a human recording instead of the synthetic voice: replace the WAV of each scene in `~/Documents/EduBridge-Video/audio/<lang>/` (same file names, `S0.wav` ...) and run step 3 again, or swap the audio clips in the `.fcproj`.
