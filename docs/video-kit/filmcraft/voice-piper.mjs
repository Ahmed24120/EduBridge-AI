// Plan B for the narration when the free Gemini voice has no quota left: Piper, a free open-source neural voice that runs
// on this computer (no network, no account, not Microsoft). The Arabic model is ar_JO-kareem-medium (CC BY 4.0, one male voice).
//   python3 -m venv /tmp/piper-try/v && /tmp/piper-try/v/bin/pip install piper-tts
//   curl -L -o /tmp/piper-try/kareem.onnx      https://huggingface.co/rhasspy/piper-voices/resolve/main/ar/ar_JO/kareem/medium/ar_JO-kareem-medium.onnx
//   curl -L -o /tmp/piper-try/kareem.onnx.json https://huggingface.co/rhasspy/piper-voices/resolve/main/ar/ar_JO/kareem/medium/ar_JO-kareem-medium.onnx.json
//   node docs/video-kit/filmcraft/voice-piper.mjs ar        → $WORK/audio/ar/S0.wav ...
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SCENES } from '../story.mjs';

const lang = process.argv[2] || 'ar';
const PY = process.env.PIPER_PY || '/tmp/piper-try/v/bin/python';
const MODEL = process.env.PIPER_MODEL || '/tmp/piper-try/kareem.onnx';
const WORK = process.env.WORK || path.join(os.homedir(), 'Documents/EduBridge-Video');
const dir = path.join(WORK, 'audio', lang);
fs.mkdirSync(dir, { recursive: true });
for (const sc of SCENES) {
  const out = path.join(dir, `${sc.id}.wav`);
  if (fs.existsSync(out)) continue;
  // a little length_scale > 1 = a calmer pace
  execFileSync(PY, ['-m', 'piper', '-m', MODEL, '--length-scale', process.env.PIPER_SCALE || '0.88', '--sentence-silence', '0.3', '-f', out, '--', sc[lang]], { stdio: ['ignore', 'ignore', 'inherit'] });
  console.log(sc.id, fs.statSync(out).size, 'bytes');
}
