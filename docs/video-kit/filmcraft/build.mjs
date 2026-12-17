// Step 3 of the FilmCraft video build: the edit itself, driven through FilmCraft's own engine (filmcraft-cli).
//   node docs/video-kit/filmcraft/build.mjs en|ar [--no-export]
// FilmCraft does: the sequence, the screenshot clips, the animated zoom (motion keyframes), the cross dissolves, the fades
// (opacity keyframes), the audio track and the MP4 export. Inputs: $WORK/audio/<lang>/S*.wav (voice.mjs), $WORK/gfx/<lang>
// (graphics.mjs), docs/video-kit/images (capture.mjs). Output: $WORK/EduBridge-<lang>.mp4 and the project $WORK/EduBridge-<lang>.fcproj
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SCENES } from '../story.mjs';
import { stepFor, WIN, PHONE } from './graphics.mjs';

const lang = process.argv[2];
if (!['en', 'ar'].includes(lang)) throw new Error('usage: build.mjs en|ar');
const here = path.dirname(fileURLToPath(import.meta.url));
const IMAGES = path.resolve(here, '../images');
const WORK = process.env.WORK || path.join(os.homedir(), 'Documents/EduBridge-Video');
const FC = process.env.FILMCRAFT || path.join(os.homedir(), 'Tools/filmcraft/filmcraft-cli');
const GFX = path.join(WORK, 'gfx', lang);
const AUDIO = path.join(WORK, 'audio', lang);
const PROJECT = path.join(WORK, `EduBridge-${lang}.fcproj`);
const MP4 = path.join(WORK, `EduBridge-${lang}.mp4`);
const TICKS = 254016000000;
const fr = (s) => Math.round(s * 30) / 30; // every time lands exactly on a frame
const tk = (s) => Math.round(fr(s) * TICKS);
const LEAD = 0.6, TAIL = 1.0, MIN_SHOT = 2.6;
const INTRO = { S0: [[0, 1.6], [1, 2.6]], S6: [[0, 1.0], [1, 1.4], [2, 1.4], [3, 1.4], [4, 1.6]] }; // slide state, seconds
const shotsInfo = JSON.parse(fs.readFileSync(path.join(here, '../shots.json'), 'utf8'));
const info = new Map(shotsInfo.map((s) => [s.file.replace(/^\d+-/, '').replace(/\.png$/, ''), s]));

function wavSeconds(file) { // read the real length from the WAV header
  const b = fs.readFileSync(file);
  let p = 12, rate = 24000, ch = 1, bits = 16, data = 0;
  while (p + 8 <= b.length) {
    const id = b.toString('ascii', p, p + 4), size = b.readUInt32LE(p + 4);
    if (id === 'fmt ') { ch = b.readUInt16LE(p + 10); rate = b.readUInt32LE(p + 12); bits = b.readUInt16LE(p + 22); }
    if (id === 'data') { data = Math.min(size, b.length - p - 8); break; }
    p += 8 + size + (size % 2);
  }
  return data / (rate * ch * (bits / 8));
}

// ---------- timeline ----------
let t = 0;
const scenes = [];
const ONLY = process.env.ONLY?.split(','); // e.g. ONLY=S0,S1 builds a short test
for (const sc of SCENES) {
  if (ONLY && !ONLY.includes(sc.id)) continue;
  const wav = path.join(AUDIO, `${sc.id}.wav`);
  if (!fs.existsSync(wav)) throw new Error(`missing narration ${wav} (run voice.mjs ${lang})`);
  const speech = wavSeconds(wav);
  const intro = (INTRO[sc.id] || []).reduce((a, [, d]) => a + d, 0);
  const dur = +Math.max(sc.seconds, LEAD + speech + TAIL, intro + sc.shots.length * MIN_SHOT).toFixed(2);
  const sentences = sc[lang].match(/[^.!?؟]+[.!?؟]*/g).map((s) => s.trim()).filter(Boolean);
  const chars = sentences.reduce((n, s) => n + s.length, 0);
  let c = t + LEAD;
  const captions = sentences.map((s, k) => { const len = (s.length / chars) * speech; const cue = { k, start: c, end: c + len }; c += len; return cue; });
  // shots share what is left after the intro slides
  const room = dur - intro;
  const weights = sc.shots.map((_, i) => (i === 0 ? 1.25 : 1));
  const wsum = weights.reduce((a, b) => a + b, 0);
  let at = t + intro;
  const shots = sc.shots.map((name, i) => {
    const d = (room * weights[i]) / wsum;
    const o = { name, scene: sc.id, start: at, dur: d, ...info.get(name) };
    at += d;
    return o;
  });
  scenes.push({ ...sc, start: t, dur, speech, intro, captions, shots });
  t += dur;
}
const TOTAL = t;
console.log(`${lang}: ${scenes.length} scenes, ${Math.floor(TOTAL / 60)}:${String(Math.round(TOTAL % 60)).padStart(2, '0')}`);

// ---------- FilmCraft: two passes ----------
// filmcraft-cli reads a whole script before it answers, so: pass 1 places every clip, then pass 2 (motion keyframes, fades,
// transitions) refers to the clips that pass 1 created. A placed clip is written "$C<n>" until its real id is known.
// 1. import everything the edit uses
const need = new Map(); // key → file
const add = (key, file) => { if (!fs.existsSync(file)) throw new Error('missing ' + file); need.set(key, file); };
for (const s of scenes) {
  add('wav-' + s.id, path.join(AUDIO, `${s.id}.wav`));
  for (const sh of s.shots) {
    add('img-' + sh.file, path.join(IMAGES, sh.file));
    if (sh.size === 'desktop') {
      if (fs.existsSync(path.join(GFX, `tag-${sh.name}.png`))) add('tag-' + sh.name, path.join(GFX, `tag-${sh.name}.png`));
      if (fs.existsSync(path.join(GFX, `ring-${sh.name}.png`))) add('ring-' + sh.name, path.join(GFX, `ring-${sh.name}.png`));
    }
    add('chrome-' + s.id + '-' + stepFor(s.id, sh.name), path.join(GFX, `chrome-${s.id}-${stepFor(s.id, sh.name)}.png`));
  }
  for (const c of s.captions) add(`cap-${s.id}-${c.k}`, path.join(GFX, `cap-${s.id}-${c.k}.png`));
}
for (const n of [0, 1]) add('slide-paper-' + n, path.join(GFX, `slide-paper-${n}.png`));
for (let n = 0; n <= 4; n++) add('slide-barriers-' + n, path.join(GFX, `slide-barriers-${n}.png`));
add('slide-outro', path.join(GFX, 'slide-outro.png'));

fs.rmSync(PROJECT, { force: true });
const keys = [...need.keys()];
const imp = spawnSync(FC, ['--save-as', PROJECT, 'import', ...keys.map((k) => need.get(k))], { encoding: 'utf8' });
if (imp.status !== 0) throw new Error('import failed: ' + imp.stderr);
const ids = JSON.parse(imp.stdout).items;
const item = new Map(keys.map((k, i) => [k, ids[i]]));
console.log(`imported ${ids.length} files`);

// 2. the sequence: V1 pictures, V2-V4 extra phones, V5 rings, V6 frame+titles, V7 labels, V8 outro, V9 captions · A1 narration
const pass1 = [{ id: 'file.newSequence', params: { name: 'EduBridge ' + lang.toUpperCase(), width: 1920, height: 1080, fps: 30, video: 9, audio: 2 } }];
const pass2 = [];
const fc = { cmd: (id, params) => { pass2.push({ id, params }); }, count: 0 };
const place = async (key, track, start, dur, extra = {}) => { pass1.push({ id: 'timeline.place', params: { item: item.get(key), track, seconds: fr(start), duration: { seconds: fr(start + dur) - fr(start) }, ...(extra.video === false ? {} : { audio: false }), ...extra } }); return `$C${pass1.length - 1}`; };
const kf = async (clip, effect, param, time, value) => fc.cmd('effects.setParam', { clip, effect, param, value, time: tk(time), keyframe: true });
// setParam takes sequence time, setInterpolation takes time inside the clip
const smoothKeys = async (clip, param, times, origin) => fc.cmd('effects.setInterpolation', { keyframes: times.map((x) => ({ clip, effect: 0, param, time: tk(x) - tk(origin) })), interpolation: 'autoBezier' });
const fade = async (clip, start, dur, inS = 0.4, outS = 0.4) => { // opacity: 0 → 100 → 0
  await kf(clip, 'opacity', 'opacity', start, 0);
  await kf(clip, 'opacity', 'opacity', start + inS, 100);
  await kf(clip, 'opacity', 'opacity', start + dur - outS, 100);
  await kf(clip, 'opacity', 'opacity', start + dur, 0);
};
const dissolve = async (clip, frames = 12) => fc.cmd('sequence.applyVideoTransition', { clip, effect: 'cross_dissolve', frames });

const FIT = (WIN.w / 1920) * 100; // 77.08 % : a 1920-px screenshot exactly fills the window
const CX = WIN.x + WIN.w / 2, CY = WIN.y + WIN.h / 2;
const clampv = (x, a, b) => Math.min(b, Math.max(a, x));

for (const sc of scenes) {
  // narration
  await place('wav-' + sc.id, 'A1', sc.start + LEAD, sc.speech, { video: false });
  // intro slides (V6)
  let at = sc.start;
  const slideKey = (n) => (sc.id === 'S0' ? 'slide-paper-' + n : 'slide-barriers-' + n);
  let first = true;
  for (const [state, d] of INTRO[sc.id] || []) {
    const clip = await place(slideKey(state), 'V6', at, d);
    if (!first) await dissolve(clip, 6);
    first = false; at += d;
  }
  // picture clips
  const phoneTracks = ['V1', 'V2', 'V3', 'V4'];
  const chromeSegs = [];
  for (const [i, sh] of sc.shots.entries()) {
    const key = `chrome-${sc.id}-${stepFor(sc.id, sh.name)}`;
    const last = chromeSegs[chromeSegs.length - 1];
    if (last && last.key === key) last.end = sh.start + sh.dur; else chromeSegs.push({ key, start: i === 0 ? sc.start + sc.intro : sh.start, end: sh.start + sh.dur });
    const end = sh.start + sh.dur;
    if (sh.size !== 'desktop') { // phones: each stays on screen until the end of the scene, on its own track
      const x = PHONE.x0 + i * (PHONE.w + PHONE.gap) + PHONE.w / 2;
      const y = PHONE.y + PHONE.pad + (PHONE.h - 2 * PHONE.pad) / 2;
      const len = sc.start + sc.dur - sh.start;
      const clip = await place('img-' + sh.file, phoneTracks[i], sh.start, len);
      await kf(clip, 'motion', 'scale', sh.start, ((PHONE.w - 2 * PHONE.pad) / 780) * 100);
      await kf(clip, 'motion', 'position', sh.start, [x, y]);
      await fade(clip, sh.start, len, 0.5, 0.3);
      continue;
    }
    const clip = await place('img-' + sh.file, 'V1', sh.start, sh.dur);
    const f = sh.focus;
    const partial = f && (f.w * f.h) / (1920 * 1080) < 0.62;
    const zt = partial ? clampv(Math.min(1920 / f.w, 1080 / f.h) * 0.88, 1, 1.4) : 1.06;
    const pos = (z) => { // keep the point of interest in the middle of the window, never show the edge of the picture
      const s = (FIT / 100) * z;
      const c = partial ? [f.x + f.w / 2, f.y + f.h / 2] : [960, 540];
      const k = partial ? 1 : 0;
      const px = CX - (c[0] - 960) * s * k, py = CY - (c[1] - 540) * s * k;
      const mx = 960 * s - WIN.w / 2, my = 540 * s - WIN.h / 2;
      return [clampv(px, CX - mx, CX + mx), clampv(py, CY - my, CY + my)];
    };
    const lastKey = end - 0.1; // the last keyframe must lie inside the clip
    const times = partial ? [sh.start, sh.start + 0.7, sh.start + 2.0, lastKey] : [sh.start, lastKey];
    const zs = partial ? [1, 1, zt, zt * 1.02] : [1, zt];
    for (const [j, tt] of times.entries()) { await kf(clip, 'motion', 'scale', tt, FIT * zs[j]); await kf(clip, 'motion', 'position', tt, pos(zs[j])); }
    await smoothKeys(clip, 'scale', times, sh.start); await smoothKeys(clip, 'position', times, sh.start);
    const prev = sc.shots[i - 1];
    if (prev && prev.size === 'desktop') await dissolve(clip, 12);
    // amber ring around the part being explained (same motion as the picture)
    if (item.has('ring-' + sh.name)) {
      const ring = await place('ring-' + sh.name, 'V5', sh.start, sh.dur);
      for (const [j, tt] of times.entries()) { await kf(ring, 'motion', 'scale', tt, FIT * zs[j]); await kf(ring, 'motion', 'position', tt, pos(zs[j])); }
      await smoothKeys(ring, 'scale', times, sh.start); await smoothKeys(ring, 'position', times, sh.start);
      await fade(ring, sh.start + 1.2, sh.dur - 1.2, 0.5, 0.4);
    }
    // our own small label (V7)
    if (item.has('tag-' + sh.name) && sh.dur > 2.4) {
      const tag = await place('tag-' + sh.name, 'V7', sh.start + 1.0, sh.dur - 1.0);
      await fade(tag, sh.start + 1.0, sh.dur - 1.0, 0.4, 0.4);
    }
  }
  // frame + title (V6)
  for (const [j, seg] of chromeSegs.entries()) {
    const clip = await place(seg.key, 'V6', seg.start, Math.min(seg.end, sc.start + sc.dur) - seg.start);
    if (j > 0 || sc.intro > 0 || sc.id !== 'S0') await dissolve(clip, 10).catch(() => {});
  }
  // captions (V9)
  for (const c of sc.captions) {
    if (sc.id === 'S13' && c.start > sc.start + 3.0) continue; // the closing card already shows the tagline
    const clip = await place(`cap-${sc.id}-${c.k}`, 'V9', c.start, c.end - c.start + 0.1);
    await fade(clip, c.start, c.end - c.start + 0.1, 0.15, 0.15);
  }
  if (sc.id === 'S13') { // outro card
    const o = await place('slide-outro', 'V8', sc.start + 2.8, sc.dur - 2.8);
    await kf(o, 'opacity', 'opacity', sc.start + 2.8, 0); await kf(o, 'opacity', 'opacity', sc.start + 3.8, 100);
  }
  process.stdout.write(`${sc.id} `);
}
// pass 1: place everything
const run = (name, lines, extra = []) => {
  const file = path.join(WORK, `_${lang}-${name}.jsonl`);
  fs.writeFileSync(file, lines.map((l) => JSON.stringify(l)).join('\n') + '\n');
  const r = spawnSync(FC, ['--project', PROJECT, '--save', ...extra, 'run', file], { encoding: 'utf8', maxBuffer: 1 << 28 });
  const out = r.stdout.trim().split('\n').filter(Boolean).map((l) => JSON.parse(l));
  return { status: r.status, out, stderr: r.stderr };
};
const r1 = run('place', pass1);
const bad1 = r1.out.filter((o) => !o.ok);
if (bad1.length) { console.error('pass 1 failed:', JSON.stringify(bad1.slice(0, 3))); process.exit(1); }
const clipOf = (n) => r1.out[n].result.clips[0];
console.log(`\npass 1: ${pass1.length} commands`);
// pass 2: motion, fades, transitions
const fixed = pass2.map((c) => JSON.parse(JSON.stringify(c).replace(/"\$C(\d+)"/g, (_, n) => String(clipOf(+n)))));
const r2 = run('motion', fixed, ['--keep-going']);
const bad2 = r2.out.filter((o) => !o.ok);
console.log(`pass 2: ${fixed.length} commands, ${bad2.length} refused`);
for (const o of bad2.slice(0, 5)) console.log('  refused:', o.id, JSON.stringify(o).slice(0, 220));
console.log('project saved:', PROJECT);
if (process.argv.includes('--no-export')) process.exit(0);
const ex = spawnSync(FC, ['--project', PROJECT, 'export', MP4, '--preset', 'Match Source – Adaptive Medium Bitrate'], { encoding: 'utf8' });
console.log(ex.stdout.slice(-400), ex.stderr.slice(-400));
process.exit(ex.status);
