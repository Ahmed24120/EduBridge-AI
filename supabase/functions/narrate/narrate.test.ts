import { describe, expect, it, vi } from 'vitest';
import { MemoryUsageStore } from '../_shared/fakes.ts';
import { AzureVoice, handleNarrate, ssml, voices } from './handler.ts';

describe('neural speech', () => {
  it('uses the three fixed voices, escapes injected SSML and supports mixed language', () => {
    for (const language of ['ar', 'fr', 'en'] as const) {
      const xml = ssml({ language, auto: false, text: '<audio src="secret"/> & water' });
      expect(xml).toContain(voices[language]);
      expect(xml).not.toContain('<audio');
      expect(xml).toContain('&amp;');
    }
    const xml = ssml({
      language: 'en',
      auto: true,
      text: 'The water in the river is warm. عندما يتبخر الماء يرتفع إلى السماء. Le soleil chauffe les eaux de la rivière.',
    });
    for (const name of Object.values(voices)) expect(xml).toContain(name);
  });
  it('returns audio only and stops at the usage limit', async () => {
    const send = vi
      .fn()
      .mockResolvedValue(new Response(new Blob(['audio'], { type: 'audio/mpeg' })));
    const deps = {
      voice: new AzureVoice('westeurope', 'mock', send),
      store: new MemoryUsageStore(),
      salt: 'salt',
      allowedOrigins: ['*'],
      limits: { perClientPerHour: 1, dailyCap: 10 },
    };
    const post = () =>
      new Request('https://example.test/narrate', {
        method: 'POST',
        body: JSON.stringify({ language: 'fr', auto: false, text: 'Bonjour.' }),
      });
    const response = await handleNarrate(post(), deps);
    expect(await response.text()).toBe('audio');
    expect((await handleNarrate(post(), deps)).status).toBe(429);
    expect(send).toHaveBeenCalledOnce();
  });
});
