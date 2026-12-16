import { describe, expect, it, vi } from 'vitest';
import { MemoryUsageStore } from '../_shared/fakes.ts';
import { SpeechGateway, handleNarrate } from './handler.ts';

const payload = {
  provider: 'edge',
  rate: 100,
  pitch: 0,
  gain: 0,
  segments: [
    { language: 'en', voice: 'en-US-JennyNeural', text: '<audio src="secret"/> & water' },
    { language: 'ar', voice: 'ar-SA-HamedNeural', text: 'عندما يتبخر الماء يرتفع إلى السماء.' },
    {
      language: 'fr',
      voice: 'fr-FR-YvesNeural',
      text: 'Le soleil chauffe les eaux de la rivière.',
    },
  ],
};
const post = (body: unknown = payload) =>
  new Request('https://example.test/narrate', { method: 'POST', body: JSON.stringify(body) });
function setup(reply: Response) {
  const send = vi.fn<typeof fetch>().mockResolvedValue(reply);
  return {
    send,
    voice: new SpeechGateway('https://voice.example.test', 'x'.repeat(32), send),
    store: new MemoryUsageStore(),
    salt: 'salt',
    allowedOrigins: ['*'],
    limits: { perClientPerHour: 1, dailyCap: 10 },
  };
}
describe('neural speech', () => {
  it('preserves all three languages and passes injection strings as JSON text, never as SSML', async () => {
    const deps = setup(new Response('secret error', { status: 500 }));
    const result = await handleNarrate(post(), deps);
    const [url, options] = deps.send.mock.calls[0];
    expect(String(url)).toBe('https://voice.example.test/synthesize');
    expect(JSON.parse(String(options?.body))).toEqual(payload);
    expect(options?.redirect).toBe('error');
    expect(result.status).toBe(503);
    expect(await result.text()).not.toContain('secret');
  });
  it('returns audio only, exposes timing and stops at the usage limit', async () => {
    const data = 'audio'.repeat(30);
    const deps = setup(
      new Response(data, {
        headers: {
          'Content-Type': 'audio/mpeg',
          'X-Audio-Cues': '[[0,100,700]]',
          other: 'private',
        },
      }),
    );
    const response = await handleNarrate(post(), deps);
    expect(await response.text()).toBe(data);
    expect(response.headers.get('other')).toBeNull();
    expect(response.headers.get('X-Audio-Cues')).toBe('[[0,100,700]]');
    expect((await handleNarrate(post(), deps)).status).toBe(429);
    expect(deps.send).toHaveBeenCalledOnce();
  });
  it('rejects unsupported pitch, invalid text, arbitrary URLs and oversized batches before calling the service', async () => {
    const deps = setup(new Response());
    for (const req of [
      { ...payload, provider: 'piper', pitch: 10 },
      { catalog: 'file' },
      { ...payload, url: 'http://example.test' },
      { ...payload, segments: [] },
      { ...payload, segments: Array(121).fill(payload.segments[0]) },
    ]) {
      expect((await handleNarrate(post(req), deps)).status).toBe(400);
    }
    expect(deps.send).not.toHaveBeenCalled();
  });
  it('rejects oversized streams even without a Content-Length and denies insecure service URLs', async () => {
    const deps = setup(new Response());
    const request = post({ catalog: 'edge' + ' '.repeat(50000) });
    expect((await handleNarrate(request, deps)).status).toBe(400);
    const voice = new SpeechGateway('http://invalid.test', 'x'.repeat(32), deps.send);
    expect((await handleNarrate(post(), { ...deps, voice })).status).toBe(503);
    expect(deps.send).not.toHaveBeenCalled();
  });
  it('validates discovery metadata and excludes server fields', async () => {
    const deps = setup(
      Response.json({
        id: 'piper',
        rate: true,
        pitch: false,
        gain: true,
        online: false,
        format: 'wav',
        version: '1',
        timing: 'measured-sentence',
        voices: [],
        internal: 'private',
      }),
    );
    const response = await handleNarrate(post({ catalog: 'piper' }), deps);
    expect(response.status).toBe(200);
    expect(await response.text()).not.toContain('private');
    expect(String(deps.send.mock.calls[0][0])).toContain('/voices?provider=piper');
  });
});
