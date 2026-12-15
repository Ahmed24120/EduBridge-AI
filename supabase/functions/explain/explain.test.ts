import { describe, expect, it } from 'vitest';
import { FakeLlm, MemoryUsageStore } from '../_shared/fakes.ts';
import type { LlmOutcome } from '../_shared/llm.ts';
import { handleExplain, type ExplainDeps } from './handler.ts';

const CONTEXT = 'Inside the leaf, light energy turns water and carbon dioxide into glucose, a sugar the plant uses to grow.';

function deps(outcomes: LlmOutcome<unknown>[], store = new MemoryUsageStore(), perHour = 40): ExplainDeps & {
  llm: FakeLlm;
  store: MemoryUsageStore;
} {
  return {
    llm: new FakeLlm(outcomes),
    store,
    limits: { perClientPerHour: perHour, dailyCap: 200 },
    salt: 's',
    allowedOrigins: ['*'],
  };
}

function post(body: Record<string, unknown>, ip = '198.51.100.7'): Request {
  return new Request('https://fn.test/explain', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-forwarded-for': ip },
    body: JSON.stringify({ kind: 'word', text: 'glucose', context: CONTEXT, textLanguage: 'en', helpLanguage: 'ar', ...body }),
  });
}

const ARABIC = { translation: 'الجلوكوز', meaning: 'نوع من السكر يصنعه النبات في الورقة ويستعمله لينمو.' };

async function explanation(res: Response): Promise<Record<string, unknown>> {
  expect(res.status).toBe(200);
  return ((await res.json()) as { explanation: Record<string, unknown> }).explanation;
}

describe('handleExplain', () => {
  it('English word + help language Arabic: translation and meaning in Arabic, with the paragraph as context', async () => {
    const d = deps([{ ok: true, value: ARABIC }]);
    const e = await explanation(await handleExplain(post({}), d));
    expect(e).toEqual({ kind: 'word', text: 'glucose', language: 'ar', ...ARABIC });
    expect(d.llm.requests[0].user).toContain('<context>Inside the leaf');
    expect(d.llm.requests[0].user).toContain('translated into Arabic');
  });

  it('same word in the same paragraph: served from the cache, no AI call and no quota', async () => {
    const store = new MemoryUsageStore();
    await handleExplain(post({}), deps([{ ok: true, value: ARABIC }], store));
    const second = deps([], store);
    const res = await handleExplain(post({ text: 'Glucose' }), second);
    expect(((await res.json()) as { cached: boolean }).cached).toBe(true);
    expect(second.llm.requests).toHaveLength(0);
    expect(store.calls).toHaveLength(1);
  });

  it('refuses an "Arabic" answer written in English, then asks again with the reason', async () => {
    const d = deps([
      { ok: true, value: { translation: 'glucose', meaning: 'A kind of sugar made by the plant.' } },
      { ok: true, value: ARABIC },
    ]);
    await explanation(await handleExplain(post({}), d));
    expect(d.llm.requests).toHaveLength(2);
    expect(d.llm.requests[1].user).toContain('must be written in Arabic');
  });

  it('Arabic passage + help language French: French translation and meaning', async () => {
    const context = 'يلتقط الكلوروفيل طاقة ضوء الشمس، ويستعملها النبات لتحويل الماء وثاني أكسيد الكربون إلى سكر.';
    const value = {
      translation: "La chlorophylle capte l'énergie de la lumière du Soleil.",
      meaning: "La partie verte de la feuille prend l'énergie du Soleil pour que la plante fabrique son sucre.",
    };
    const d = deps([{ ok: true, value }]);
    const res = await handleExplain(post({ kind: 'passage', text: 'يلتقط الكلوروفيل طاقة ضوء الشمس', context, textLanguage: 'en', helpLanguage: 'fr' }), d);
    const e = await explanation(res);
    expect(e['language']).toBe('fr');
    expect(d.llm.requests[0].user).toContain('Language of the text: Arabic (ar)'); // letters win over "en"
  });

  it('help language = text language: no translation, only the meaning', async () => {
    const d = deps([{ ok: true, value: { translation: 'glucose', meaning: 'A sugar that the plant makes in its leaves and uses to grow.' } }]);
    const e = await explanation(await handleExplain(post({ helpLanguage: 'en' }), d));
    expect(e['translation']).toBeNull();
    expect(d.llm.requests[0].user).toContain('"translation": null');
  });

  it('rejects bad input before any quota, and limits each caller per hour', async () => {
    const d = deps([{ ok: true, value: ARABIC }, { ok: true, value: ARABIC }], new MemoryUsageStore(), 1);
    expect((await handleExplain(post({ text: '' }), d)).status).toBe(400);
    expect((await handleExplain(post({ text: 'x'.repeat(401) }), d)).status).toBe(400);
    expect((await handleExplain(post({ helpLanguage: 'de' }), d)).status).toBe(400);
    expect(d.store.calls).toHaveLength(0);
    expect((await handleExplain(post({ text: 'light' }), d)).status).toBe(200);
    expect((await handleExplain(post({ text: 'water' }), d)).status).toBe(429);
  });
});
