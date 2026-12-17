import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, statSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, relative } from 'node:path';
import assert from 'node:assert/strict';

const root = 'dist/edubridge-ai/browser';
const commit =
  process.env.GITHUB_SHA || execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
assert.match(commit, /^[\da-f]{40}$/);
const read = (file) => readFileSync(join(root, file), 'utf8');
const html = read('index.html');
assert.match(html, /<base href="\/">/);
assert.match(html, /<app-root>/);
assert.match(html, /src="main-[\w-]+\.js"/);
assert.match(html, /href="styles-[\w-]+\.css"/);
assert.match(read('_headers'), /Content-Security-Policy:.*script-src 'self';/);
assert(!existsSync(join(root, '404.html')), 'Pages SPA fallback requires no root 404.html');

// Offline mode (docs/PLAN-OFFLINE.md): the headers allow the worker and the manifest, and the worker's
// manifest lists the app (including every lazy chunk) but never the files the site checks itself,
// never a call to the AI, and keeps the demo recordings lazy.
assert.match(read('_headers'), /worker-src 'self'; manifest-src 'self'/);
for (const file of ['ngsw.json', 'ngsw-worker.js', 'safety-worker.js', 'manifest.webmanifest']) {
  assert(existsSync(join(root, file)), 'Missing offline file ' + file);
}
const ngsw = JSON.parse(read('ngsw.json'));
const shell = ngsw.assetGroups.find((group) => group.name === 'app');
const audio = ngsw.assetGroups.find((group) => group.name === 'demo-audio');
assert(shell && audio, 'ngsw.json needs the app and demo-audio groups');
assert.equal(audio.installMode, 'lazy');
assert.equal(shell.installMode, 'prefetch');
assert(shell.urls.includes('/index.html') && shell.urls.some((url) => /^\/main-.*\.js$/.test(url)));
const lazyChunks = readdirSync(root).filter((name) => /^chunk-.*\.js$/.test(name));
assert(lazyChunks.length > 10 && lazyChunks.every((name) => shell.urls.includes('/' + name)), 'Every lazy chunk must be cached');
const cachedUrls = ngsw.assetGroups.flatMap((group) => group.urls);
assert(!cachedUrls.some((url) => /release\.json|version\.json|ngsw|supabase/.test(url)), 'These must never be cached');
assert(!ngsw.dataGroups?.length, 'No data group: answers of the AI are never cached');
assert.equal(JSON.parse(read('manifest.webmanifest')).start_url, '/');
for (const [, asset] of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
  if (asset !== '/') assert(existsSync(join(root, asset)), 'Missing Angular asset');
}
const files = readdirSync(root, { recursive: true, withFileTypes: true });
assert(files.length < 20000);
const manifest = JSON.parse(readFileSync('src/app/core/demo-audio.json', 'utf8'));
const recordings = new Map();
// The Arabic lesson's recordings are optional until scripts/render-demo-audio.mjs has made them.
for (const id of ['water-cycle', 'adding-fractions', 'photosynthesis-ar']) {
  const lesson = JSON.parse(readFileSync('src/assets/demo/' + id + '.json', 'utf8'));
  assert.equal(lesson.source, 'demo');
  for (const section of lesson.sections) {
    for (const version of [
      { lang: lesson.language, paragraphs: section.paragraphs },
      ...section.adaptations.LANGUAGE.translations,
    ]) {
      const key = [id, section.id, version.lang].join('-');
      if (!manifest[key] && id === 'photosynthesis-ar') continue;
      assert.equal(
        createHash('sha256').update(version.paragraphs.join('\n\n')).digest('hex'),
        manifest[key].source,
      );
      recordings.set(join('demo-audio', key + '.mp3'), manifest[key].digest);
    }
  }
}
assert.ok(recordings.size >= 21);
let api = false;
for (const item of files) {
  assert(!item.isSymbolicLink());
  if (item.isDirectory()) continue;
  const path = join(item.parentPath, item.name);
  assert(statSync(path).size <= 25 * 1024 * 1024, 'Oversized Pages asset');
  const name = relative(root, path);
  if (recordings.has(name)) {
    assert.equal(
      createHash('sha256').update(readFileSync(path)).digest('hex'),
      recordings.get(name),
    );
    recordings.delete(name);
    continue;
  }
  assert(
    !item.name.startsWith('.') &&
      !/^_worker|\.map$|\.pdf$|\.log$|\.wav$|\.mp3$|\.onnx$|\.pem$/i.test(item.name),
    'Unexpected asset',
  );
  if (!/\.(js|css|html|json)$/i.test(item.name)) continue;
  const code = readFileSync(path, 'utf8');
  assert(
    !/(?:https?:\/\/(?:localhost|127\.0\.0\.1|0\.0\.0\.0)|gh[pousr]_[\w]{28,}|github_pat_[\w]{30,}|sb_secret_[\w-]{15,}|AIza[\w-]{35}|sk-ant-[\w-]{20,}|eyJ[\w-]{16,}\.[\w-]{20,}\.|BEGIN [A-Z ]*PRIVATE KEY|SUPABASE_SERVICE_ROLE_KEY|CLOUDFLARE_API_TOKEN|GEMINI_API_KEY|TTS_SERVICE_TOKEN)/i.test(
      code,
    ),
    'Potential secret or local endpoint in ' + item.name,
  );
  api ||= code.includes('https://gtmxwdoscijeurysabpe.supabase.co/functions/v1');
}
assert.equal(recordings.size, 0, 'Missing public demo recording');
assert(api, 'Missing production function endpoint');
writeFileSync(join(root, 'version.json'), JSON.stringify({ commit }) + '\n');
console.log('Verified Angular production output', commit);
