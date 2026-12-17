// Renders the demo lessons' audio ONCE with the deployed `narrate` function (Gemini TTS, voice and style
// from GEMINI_READING in src/app/shared/speech-contract.ts), encodes small MP3s (40 kbit/s mono) into
// public/demo-audio/ and rewrites src/app/core/demo-audio.json. The app then plays these files directly:
// no server call for demo lessons.
//
// Each recording = 1 call to `narrate` = 1 unit of the shared AI quota (LLM_PER_HOUR per visitor,
// LLM_DAILY_CAP for the app). Gemini's free TTS quota resets at midnight Pacific time (08:00 in Nouakchott).
//
//   node scripts/render-demo-audio.mjs --dry-run            list what would be rendered (no call)
//   node scripts/render-demo-audio.mjs --only=photosynthesis-ar
//   node scripts/render-demo-audio.mjs --voice-en=Achernar --voice-fr=Achernar --voice-ar=Achernar
//
// A recording that fails keeps its previous file and manifest entry (nothing is half written).
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { Mp3Encoder } from '@breezystack/lamejs';

const NARRATE = 'https://gtmxwdoscijeurysabpe.supabase.co/functions/v1/narrate';
const ORIGIN = 'https://edubridge-ai.pages.dev';
const LESSONS = ['water-cycle', 'adding-fractions', 'photosynthesis-ar'];
const MANIFEST = 'src/app/core/demo-audio.json';
const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')).map(([k, v]) => [k, v ?? true]));

// Default voices: read from the shared constant, so the script and the app never disagree.
const contract = readFileSync('src/app/shared/speech-contract.ts', 'utf8');
const voiceLine = contract.match(/voice: \{ en: '(\w+)', fr: '(\w+)', ar: '(\w+)' \}/);
if (!voiceLine) throw new Error('GEMINI_READING.voice not found in speech-contract.ts');
const voices = { en: args['voice-en'] ?? voiceLine[1], fr: args['voice-fr'] ?? voiceLine[2], ar: args['voice-ar'] ?? voiceLine[3] };
const RATE = 85; // "slow" style of GEMINI_READING: calm, clear, speaking slowly

const sha256 = (data) => createHash('sha256').update(data).digest('hex');

/** Same split as the app (narration.ts, demo()): one cue per piece, so highlighting follows. */
const pieces = (text) => text.split(/(?<=[.!?؟])\s+|\n+/u);

function jobs() {
  const out = [];
  for (const id of LESSONS) {
    if (args.only && args.only !== id) continue;
    const lesson = JSON.parse(readFileSync(`src/assets/demo/${id}.json`, 'utf8'));
    for (const section of lesson.sections) {
      const editions = [{ lang: lesson.language, paragraphs: section.paragraphs }, ...section.adaptations.LANGUAGE.translations];
      for (const { lang, paragraphs } of editions) {
        out.push({ key: `${id}-${section.id}-${lang}`, lang, text: paragraphs.join('\n\n') });
      }
    }
  }
  return out;
}

function wavToMp3(wav) {
  const view = new DataView(wav.buffer, wav.byteOffset, wav.byteLength);
  let at = 12, rate = 24000, channels = 0, bits = 0, pcm = null;
  while (at + 8 <= wav.length) {
    const id = String.fromCharCode(...wav.subarray(at, at + 4));
    const size = view.getUint32(at + 4, true);
    if (id === 'fmt ') {
      channels = view.getUint16(at + 10, true);
      rate = view.getUint32(at + 12, true);
      bits = view.getUint16(at + 22, true);
    }
    if (id === 'data') {
      const end = Math.min(at + 8 + size, wav.length);
      pcm = new Int16Array(wav.buffer.slice(wav.byteOffset + at + 8, wav.byteOffset + end - ((end - at - 8) % 2)));
      break;
    }
    at += 8 + size + (size % 2);
  }
  if (!pcm || channels !== 1 || bits !== 16) throw new Error('unexpected WAV format');
  const encoder = new Mp3Encoder(1, rate, 40);
  const parts = [];
  for (let i = 0; i < pcm.length; i += 1152) parts.push(encoder.encodeBuffer(pcm.subarray(i, i + 1152)));
  parts.push(encoder.flush());
  return Buffer.concat(parts.map((p) => Buffer.from(p)));
}

async function render(job) {
  const list = pieces(job.text);
  const segments = list.map((text, i) => ({
    text,
    language: job.lang,
    voice: voices[job.lang],
    // Long pause after a paragraph (the app does the same for generated audio).
    ...(i < list.length - 1 && /\n/.test(job.text.slice(job.text.indexOf(text) + text.length, job.text.indexOf(text) + text.length + 2)) ? { pause: 'long' } : {}),
  }));
  const started = performance.now();
  const response = await fetch(NARRATE, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: ORIGIN },
    body: JSON.stringify({ provider: 'gemini', rate: RATE, gain: 0, pitch: 0, segments }),
  });
  const ms = Math.round(performance.now() - started);
  if (!response.ok) return { ms, error: `HTTP ${response.status} ${(await response.text()).slice(0, 120)}` };
  const cues = JSON.parse(response.headers.get('x-audio-cues') || '[]');
  if (cues.length !== list.length) return { ms, error: `cues ${cues.length} for ${list.length} sentences` };
  const mp3 = wavToMp3(new Uint8Array(await response.arrayBuffer()));
  return { ms, mp3, cues };
}

const todo = jobs();
console.log(`${todo.length} recordings, voices ${JSON.stringify(voices)}, ${todo.length} calls to narrate`);
if (args['dry-run']) {
  for (const job of todo) console.log(' ', job.key, job.text.length, 'chars');
  process.exit(0);
}
const manifest = JSON.parse(readFileSync(MANIFEST, 'utf8'));
let done = 0;
for (const job of todo) {
  const result = await render(job);
  if (!result.mp3) {
    console.log(`FAIL ${job.key} after ${result.ms} ms: ${result.error}`);
    if (/HTTP 429/.test(result.error)) break; // quota: stop, keep what is done
    continue;
  }
  const digest = sha256(result.mp3);
  writeFileSync(`public/demo-audio/${job.key}.mp3`, result.mp3);
  manifest[job.key] = { voice: voices[job.lang], source: sha256(job.text), digest, cues: result.cues };
  writeFileSync(MANIFEST, JSON.stringify(manifest, null, 2) + '\n');
  const seconds = (result.cues.at(-1)[2] / 1000).toFixed(1);
  console.log(`ok ${job.key}: ${result.ms} ms, ${seconds} s of audio, ${(result.mp3.length / 1024).toFixed(0)} KB`);
  done++;
}
console.log(`${done}/${todo.length} rendered`);
