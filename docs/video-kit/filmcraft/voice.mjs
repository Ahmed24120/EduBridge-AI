// Step 1 of the FilmCraft video build: the narration, one WAV per scene, from the app's own soft Gemini voice
// (the `narrate` function; no Microsoft voice, no key in this repo).   node docs/video-kit/filmcraft/voice.mjs en|ar [Voice]
// Output: $WORK/audio/<lang>/S0.wav ...   (WORK defaults to ~/Documents/EduBridge-Video). Existing files are kept.
// The app limits AI calls (40 per hour per visitor): on a 429 this script waits and tries again.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SCENES } from '../story.mjs';

const lang = process.argv[2];
const voice = process.argv[3] || 'Achernar'; // Soft. Others: Vindemiatrix (Gentle), Sulafat (Warm), Despina (Smooth)
if (!['en', 'ar'].includes(lang)) throw new Error('usage: voice.mjs en|ar [Voice]');
const WORK = process.env.WORK || path.join(os.homedir(), 'Documents/EduBridge-Video');
const dir = path.join(WORK, 'audio', lang);
fs.mkdirSync(dir, { recursive: true });
const URL = 'https://gtmxwdoscijeurysabpe.supabase.co/functions/v1/narrate';
const sleep = (s) => new Promise((r) => setTimeout(r, s * 1000));

// --one: when the free Gemini quota allows only a few requests, read ALL scenes in ONE request (every sentence a segment, a long
// pause after each scene), then cut the WAV at the long silences. Needs the whole text under 4,000 characters.
if (process.argv.includes('--one')) {
  const segments = SCENES.flatMap((sc) => {
    const sentences = sc[lang].match(/[^.!?؟]+[.!?؟]*/g).map((x) => x.trim()).filter(Boolean);
    return sentences.map((text, i) => ({ text, language: lang, voice, pause: i === sentences.length - 1 ? 'long' : 'short' }));
  });
  const whole = path.join(dir, 'all.wav');
  if (!fs.existsSync(whole)) {
    const body = { provider: 'gemini', rate: 100, gain: 0, pitch: 0, segments };
    for (let attempt = 1; ; attempt++) {
      try {
        const r = await fetch(URL, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://edubridge-ai.pages.dev' }, body: JSON.stringify(body) });
        const buf = Buffer.from(await r.arrayBuffer());
        if (r.ok && (r.headers.get('content-type') || '').includes('audio')) { fs.writeFileSync(whole, buf); console.log('all scenes in one request:', buf.length, 'bytes'); break; }
        console.log('status', r.status, 'attempt', attempt, '— waiting');
      } catch (e) { console.log('network error', e.cause?.code ?? e.message, '— waiting'); }
      if (attempt >= 30) throw new Error('giving up');
      await sleep(180);
    }
  }
  // cut at silences
  const b = fs.readFileSync(whole);
  let p = 12, rate = 24000, dataAt = 0, dataLen = 0;
  while (p + 8 <= b.length) { const id = b.toString('ascii', p, p + 4), size = b.readUInt32LE(p + 4); if (id === 'fmt ') rate = b.readUInt32LE(p + 12); if (id === 'data') { dataAt = p + 8; dataLen = Math.min(size, b.length - dataAt); break; } p += 8 + size + (size % 2); }
  const n = dataLen >> 1, win = Math.round(rate * 0.02);
  const quiet = []; for (let i = 0; i + win <= n; i += win) { let e = 0; for (let j = 0; j < win; j++) { const v = b.readInt16LE(dataAt + (i + j) * 2); e += v * v; } quiet.push(Math.sqrt(e / win) < 200); }
  const runs = []; for (let i = 0; i < quiet.length;) { if (!quiet[i]) { i++; continue; } let j = i; while (j < quiet.length && quiet[j]) j++; runs.push([i, j]); i = j; }
  const cuts = runs.filter(([a, z]) => (z - a) * 0.02 >= 1.0).map(([a, z]) => Math.round(((a + z) / 2) * win));
  if (cuts.length !== SCENES.length - 1 && cuts.length !== SCENES.length) throw new Error(`expected ${SCENES.length - 1} long pauses, found ${cuts.length}`);
  const edges = [0, ...cuts.slice(0, SCENES.length - 1), n];
  SCENES.forEach((sc, i) => {
    const slice = b.subarray(dataAt + edges[i] * 2, dataAt + edges[i + 1] * 2);
    const head = Buffer.from(b.subarray(0, dataAt)); head.writeUInt32LE(slice.length, dataAt - 4); head.writeUInt32LE(36 + slice.length, 4);
    fs.writeFileSync(path.join(dir, `${sc.id}.wav`), Buffer.concat([head, slice]));
  });
  console.log('cut into', SCENES.length, 'scene files in', dir);
  process.exit(0);
}

for (const sc of SCENES) {
  const file = path.join(dir, `${sc.id}.wav`);
  if (fs.existsSync(file) && fs.statSync(file).size > 20000) continue;
  const body = { provider: 'gemini', rate: 100, gain: 0, pitch: 0, segments: [{ text: sc[lang], language: lang, voice }] };
  for (let attempt = 1; ; attempt++) {
    let r, buf;
    try {
      r = await fetch(URL, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://edubridge-ai.pages.dev' }, body: JSON.stringify(body) });
      buf = Buffer.from(await r.arrayBuffer());
    } catch (e) { // no network for a moment: wait and try again
      console.log(sc.id, 'network error', e.cause?.code ?? e.message, 'attempt', attempt, '— waiting');
      if (attempt >= 30) throw e;
      await sleep(30);
      continue;
    }
    if (r.ok && (r.headers.get('content-type') || '').includes('audio')) { fs.writeFileSync(file, buf); console.log(sc.id, lang, voice, buf.length, 'bytes'); break; }
    console.log(sc.id, 'status', r.status, 'attempt', attempt, '— waiting');
    if (attempt >= 30) throw new Error(`${sc.id}: giving up (status ${r.status})`);
    await sleep(r.status === 429 ? 120 : 20);
  }
  await sleep(2);
}
console.log('done', dir);
