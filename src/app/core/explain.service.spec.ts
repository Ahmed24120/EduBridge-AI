import type { Mock } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { DEMO_GLOSSARY } from '../demo/demo-glossary';
import { DEMO_LESSONS } from '../demo/demo-lessons';
import { AI_FETCH } from './ai-api';
import { ExplainService } from './explain.service';

describe('ExplainService (word bubbles)', () => {
  let fetchMock: Mock<typeof fetch>;
  const CONTEXT = 'This change from a liquid to a gas is called evaporation.';

  beforeEach(() => {
    fetchMock = vi.fn<typeof fetch>().mockRejectedValue(new TypeError('Failed to fetch'));
    TestBed.configureTestingModule({
      providers: [{ provide: AI_FETCH, useValue: ((input, init) => fetchMock(input, init)) as typeof fetch }],
    });
  });

  it('every key word of the demo lessons has a valid AR / FR / EN glossary entry', () => {
    const terms = DEMO_LESSONS.flatMap((l) => l.sections.flatMap((s) => s.keyTerms.map((t) => t.toLowerCase())));
    expect(terms.length).toBeGreaterThan(20);
    expect(terms.filter((t) => !DEMO_GLOSSARY.has(t))).toEqual([]);
  });

  it('Demo mode: a key word is explained offline, in the help language', async () => {
    const service = TestBed.inject(ExplainService);
    const ar = await service.explain({ kind: 'word', text: 'Evaporation', context: CONTEXT, textLanguage: 'en', helpLanguage: 'ar' });
    expect(ar).toMatchObject({ language: 'ar', translation: 'التبخر' });
    const en = await service.explain({ kind: 'word', text: 'evaporation', context: CONTEXT, textLanguage: 'en', helpLanguage: 'en' });
    expect(en.translation).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('Demo mode: an Arabic key word is explained offline in English (no translation into Arabic)', async () => {
    const service = TestBed.inject(ExplainService);
    const context = 'تصنع النباتات الخضراء غذاءها بنفسها. تسمى هذه العملية البناء الضوئي.';
    const en = await service.explain({ kind: 'word', text: 'البناء الضوئي', context, textLanguage: 'ar', helpLanguage: 'en' });
    expect(en).toMatchObject({ language: 'en', translation: 'photosynthesis' });
    const ar = await service.explain({ kind: 'word', text: 'البناء الضوئي', context, textLanguage: 'ar', helpLanguage: 'ar' });
    expect(ar.translation).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('another word without network: the short message, never a raw error', async () => {
    const service = TestBed.inject(ExplainService);
    await expect(
      service.explain({ kind: 'word', text: 'change', context: CONTEXT, textLanguage: 'en', helpLanguage: 'ar' }),
    ).rejects.toMatchObject({ message: 'Explanations need the AI service right now.' });
  });

  it('asks the explain function once per word + paragraph, and refuses an answer in the wrong language', async () => {
    const reply = (explanation: unknown) => new Response(JSON.stringify({ explanation, cached: false }), { status: 200 });
    fetchMock.mockResolvedValueOnce(reply({ kind: 'word', text: 'change', language: 'ar', translation: 'تغيّر', meaning: 'انتقال الماء من حالة إلى أخرى.' }));
    const service = TestBed.inject(ExplainService);
    const request = { kind: 'word' as const, text: 'change', context: CONTEXT, textLanguage: 'en' as const, helpLanguage: 'ar' as const };
    expect((await service.explain(request)).translation).toBe('تغيّر');
    await service.explain(request);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toMatch(/\/explain$/);
    expect(JSON.parse(init.body as string)).toEqual({ kind: 'word', text: 'change', context: CONTEXT, textLanguage: 'en', helpLanguage: 'ar' });

    fetchMock.mockResolvedValueOnce(reply({ kind: 'word', text: 'liquid', language: 'ar', translation: 'liquid', meaning: 'Not Arabic at all.' }));
    await expect(service.explain({ ...request, text: 'liquid' })).rejects.toMatchObject({ kind: 'unavailable' });
  });
});
