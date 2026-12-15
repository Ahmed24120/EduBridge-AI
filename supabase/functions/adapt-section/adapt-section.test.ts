import { describe, expect, it } from 'vitest';
import { FakeLlm, MemoryUsageStore } from '../_shared/fakes.ts';
import type { LlmOutcome } from '../_shared/llm.ts';
import { handleAdapt, type AdaptDeps } from './handler.ts';

const SECTION = {
  title: 'Making sugar',
  paragraphs: [
    'Inside the leaf, light energy turns water and carbon dioxide into glucose.',
    'Oxygen is released as a by-product.',
  ],
  keyTerms: ['glucose', 'by-product'],
};

function deps(outcomes: LlmOutcome<unknown>[], store = new MemoryUsageStore()): AdaptDeps & { llm: FakeLlm; store: MemoryUsageStore } {
  return {
    llm: new FakeLlm(outcomes),
    store,
    limits: { perClientPerHour: 40, dailyCap: 200 },
    salt: 's',
    allowedOrigins: ['*'],
  };
}

function post(body: unknown): Request {
  return new Request('https://fn.test/adapt-section', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-forwarded-for': '198.51.100.9' },
    body: JSON.stringify(body),
  });
}

const ask = (barrier: string, extra: Record<string, unknown> = {}) =>
  post({ language: 'en', barrier, section: SECTION, markedWords: ['glucose'], ...extra });

async function adaptation(res: Response): Promise<Record<string, unknown>> {
  expect(res.status).toBe(200);
  return ((await res.json()) as { adaptation: Record<string, unknown> }).adaptation;
}

describe('LANGUAGE translations (bug: "Arabic" column showing the English text)', () => {
  const FR = ['Dans la feuille, la lumière transforme l\'eau et le dioxyde de carbone en glucose.', "L'oxygène est rejeté."];
  const AR = ['داخل الورقة، تحول طاقة الضوء الماء وثاني أكسيد الكربون إلى جلوكوز.', 'يُطلق الأكسجين كناتج ثانوي.'];

  it('English text + help language AR: a copied "Arabic" translation is refused, then asked again', async () => {
    const d = deps([
      { ok: true, value: { translations: [{ lang: 'fr', paragraphs: FR }, { lang: 'ar', paragraphs: SECTION.paragraphs }] } },
      { ok: true, value: { translations: [{ lang: 'fr', paragraphs: FR }, { lang: 'ar', paragraphs: AR }] } },
    ]);
    // The request even says "ar" (the old button): the section's letters decide.
    const a = await adaptation(await handleAdapt(ask('LANGUAGE', { language: 'ar' }), d));
    expect(d.llm.requests).toHaveLength(2);
    expect(d.llm.requests[1].user).toContain('ar translation');
    const translations = a['translations'] as { lang: string; paragraphs: string[] }[];
    expect(translations.find((t) => t.lang === 'ar')?.paragraphs).toEqual(AR);
  });

  it('gives a clear message (no raw error) when the translation stays wrong twice', async () => {
    const copy = { ok: true as const, value: { translations: [{ lang: 'fr', paragraphs: SECTION.paragraphs }, { lang: 'ar', paragraphs: SECTION.paragraphs }] } };
    const res = await handleAdapt(ask('LANGUAGE'), deps([copy, copy]));
    expect(res.status).toBe(502);
    const body = (await res.json()) as { error: { message: string } };
    expect(body.error.message).toMatch(/couldn't prepare another explanation/i);
  });

  it('Arabic text + help language FR: translations into English and French, in their own letters', async () => {
    const arabicSection = { title: 'صنع السكر', paragraphs: AR, keyTerms: [] };
    const EN = ['Inside the leaf, light energy turns water and carbon dioxide into glucose.', 'Oxygen is released as a by-product.'];
    const d = deps([
      { ok: true, value: { translations: [{ lang: 'en', paragraphs: EN }, { lang: 'fr', paragraphs: FR }] } },
    ]);
    const res = await handleAdapt(post({ language: 'fr', barrier: 'LANGUAGE', section: arabicSection, markedWords: [] }), d);
    const a = await adaptation(res);
    expect((a['translations'] as { lang: string }[]).map((t) => t.lang)).toEqual(['en', 'fr']);
    expect(d.llm.requests[0].system).toContain('English ("en") and French ("fr")');
  });
});

describe('handleAdapt', () => {
  it('VOCABULARY: reworded text + glossary, and the marked words are sent to the model', async () => {
    const d = deps([
      {
        ok: true,
        value: {
          paragraphs: ['In the leaf, light helps make glucose from water and air.', 'Oxygen is a by-product.'],
          glossary: [
            { term: 'glucose', definition: 'A kind of sugar.' },
            { term: 'glucose', definition: 'Duplicate.' },
            { term: 'by-product', definition: 'Something made on the side.' },
          ],
        },
      },
    ]);
    const a = await adaptation(await handleAdapt(ask('VOCABULARY'), d));
    expect(a['type']).toBe('VOCABULARY');
    expect((a['glossary'] as unknown[]).length).toBe(2); // duplicate removed
    expect(d.llm.requests[0].user).toContain('Words the student marked as hard: glucose');
    expect(d.llm.requests[0].system).toContain('vocabulary');
  });

  it('LANGUAGE: one translation per other app language, one paragraph per original paragraph', async () => {
    const d = deps([
      {
        ok: true,
        value: {
          translations: [
            { lang: 'fr', paragraphs: ['Dans la feuille, ...', "L'oxygène est rejeté."] },
            { lang: 'ar', paragraphs: ['داخل الورقة ...', 'يُطلق الأكسجين.'] },
            { lang: 'en', paragraphs: ['ignored', 'ignored'] },
          ],
        },
      },
    ]);
    const a = await adaptation(await handleAdapt(ask('LANGUAGE'), d));
    expect((a['translations'] as { lang: string }[]).map((t) => t.lang)).toEqual(['fr', 'ar']);
    expect(d.llm.requests[0].system).toContain('exactly 2 paragraph(s)');
  });

  it('LANGUAGE: asks again when a translation merges paragraphs', async () => {
    const d = deps([
      { ok: true, value: { translations: [{ lang: 'fr', paragraphs: ['Tout est dans un seul paragraphe.'] }, { lang: 'ar', paragraphs: ['داخل الورقة يصنع الجلوكوز.', 'يُطلق الأكسجين.'] }] } },
      { ok: true, value: { translations: [{ lang: 'fr', paragraphs: ['Dans la feuille, la lumière fait le glucose.', "L'oxygène est rejeté."] }, { lang: 'ar', paragraphs: ['داخل الورقة يصنع الجلوكوز.', 'يُطلق الأكسجين.'] }] } },
    ]);
    await adaptation(await handleAdapt(ask('LANGUAGE'), d));
    expect(d.llm.requests).toHaveLength(2);
    expect(d.llm.requests[1].user).toContain('must have exactly 2 paragraph(s)');
  });

  it('MISSING_PREREQUISITE and DENSITY (numbering removed)', async () => {
    const pre = deps([{ ok: true, value: { concept: 'Energy', explanation: 'Energy makes things happen.', example: 'Food gives you energy.' } }]);
    expect((await adaptation(await handleAdapt(ask('MISSING_PREREQUISITE'), pre)))['concept']).toBe('Energy');
    const dense = deps([{ ok: true, value: { steps: ['1. Light enters the leaf.', '2) Water and air meet.', 'Glucose is made.'] } }]);
    expect((await adaptation(await handleAdapt(ask('DENSITY'), dense)))['steps']).toEqual([
      'Light enters the leaf.',
      'Water and air meet.',
      'Glucose is made.',
    ]);
  });

  it('serves the same request from the cache, per barrier', async () => {
    const store = new MemoryUsageStore();
    await handleAdapt(ask('DENSITY'), deps([{ ok: true, value: { steps: ['A.', 'B.'] } }], store));
    const again = deps([], store);
    const res = await handleAdapt(ask('DENSITY'), again);
    expect(((await res.json()) as { cached: boolean }).cached).toBe(true);
    expect(again.llm.requests).toHaveLength(0);
    // Another barrier is another request.
    const other = deps([{ ok: true, value: { concept: 'C', explanation: 'E.', example: 'X.' } }], store);
    expect((await handleAdapt(ask('MISSING_PREREQUISITE'), other)).status).toBe(200);
    expect(other.llm.requests).toHaveLength(1);
  });

  it('gives a clear message when the AI is down, and rejects bad input without using quota', async () => {
    const down = deps([{ ok: false, reason: 'unavailable', detail: 'HTTP 503' }]);
    const res = await handleAdapt(ask('DENSITY'), down);
    expect(res.status).toBe(502);
    expect(((await res.json()) as { error: { message: string } }).error.message).toContain('use a demo lesson');

    const d = deps([]);
    expect((await handleAdapt(ask('SPELLING'), d)).status).toBe(400);
    expect((await handleAdapt(post({ language: 'en', barrier: 'DENSITY', section: { ...SECTION, paragraphs: [] } }), d)).status).toBe(400);
    expect(d.store.calls).toHaveLength(0);
  });
});
