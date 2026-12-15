import { describe, expect, it } from 'vitest';
import { FakeLlm, MemoryUsageStore } from '../_shared/fakes.ts';
import type { LlmOutcome } from '../_shared/llm.ts';
import { draftToLesson } from './build-lesson.ts';
import { handleAnalyze, type AnalyzeDeps } from './handler.ts';
import { splitParagraphs } from './paragraphs.ts';
import type { DraftQuestion, LessonDraft } from './prompt.ts';

const LESSON_TEXT = [
  'Plants make their own food through photosynthesis. They take in light energy from the Sun with a green pigment called chlorophyll.',
  'Water comes up from the roots, and carbon dioxide enters the leaves through tiny openings called stomata.',
  'Inside the leaf, light energy turns water and carbon dioxide into glucose, a sugar the plant uses to grow.',
  'Oxygen is released as a by-product. This is why plants are so important for the air that animals breathe.',
].join('\n\n');

const question = (prompt: string): DraftQuestion => ({
  prompt,
  options: [
    { text: 'The right answer', barrier: null },
    { text: 'A word mix-up', barrier: 'VOCABULARY' },
    { text: 'A missing idea', barrier: 'MISSING_PREREQUISITE' },
  ],
});

function draft(overrides: Partial<LessonDraft> = {}): LessonDraft {
  return {
    title: 'How plants make food',
    sections: [
      {
        title: 'Light and leaves',
        startParagraph: 0,
        keyTerms: ['photosynthesis', 'chlorophyll', 'not in the text'],
        check: question('What does chlorophyll do?'),
        recheck: [question('Why are leaves green?'), question('Where does the energy come from?')],
      },
      {
        title: 'Making sugar',
        startParagraph: 2,
        keyTerms: ['glucose', 'by-product'],
        check: question('What is glucose?'),
        recheck: [question('What does the plant release?'), question('Why do animals need plants?'), question('Extra')],
      },
    ],
    ...overrides,
  };
}

function deps(outcomes: LlmOutcome<unknown>[], store = new MemoryUsageStore()): AnalyzeDeps & {
  llm: FakeLlm;
  store: MemoryUsageStore;
} {
  return {
    llm: new FakeLlm(outcomes),
    store,
    limits: { perClientPerHour: 10, dailyCap: 200 },
    salt: 'test-salt',
    allowedOrigins: ['*'],
  };
}

function post(body: unknown, ip = '198.51.100.1'): Request {
  return new Request('https://fn.test/analyze-lesson', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-forwarded-for': ip, origin: 'https://edubridge.test' },
    body: JSON.stringify(body),
  });
}

describe('splitParagraphs', () => {
  it('splits on blank lines and joins wrapped lines', () => {
    expect(splitParagraphs('First line\nstill first.\n\n\n  Second.  \r\n\r\nThird.')).toEqual([
      'First line still first.',
      'Second.',
      'Third.',
    ]);
  });

  it('cuts a very long paragraph at sentence ends, in Arabic too, without losing words', () => {
    const sentence = 'هذه جملة طويلة نسبيًا عن دورة الماء في الطبيعة وكيف يتبخر الماء؟ ';
    const long = sentence.repeat(20).trim();
    const pieces = splitParagraphs(long);
    expect(pieces.length).toBeGreaterThan(1);
    expect(pieces.every((p) => p.length <= 700)).toBe(true);
    expect(pieces.join(' ')).toBe(long);
  });
});

describe('draftToLesson', () => {
  const paragraphs = splitParagraphs(LESSON_TEXT);

  it('cuts sections from the original paragraphs, word for word', () => {
    const result = draftToLesson(draft(), paragraphs, 'en', 'pasted-abc');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const lesson = result.value;
    expect(lesson.source).toBe('pasted');
    expect(lesson.sections.map((s) => s.paragraphs.length)).toEqual([2, 2]);
    expect(lesson.sections.flatMap((s) => s.paragraphs)).toEqual(paragraphs);
    expect(lesson.sections[0].keyTerms).toEqual(['photosynthesis', 'chlorophyll']); // invented term dropped
    expect(lesson.sections[1].recheck).toHaveLength(2);
    expect(lesson.sections[0].adaptations).toEqual({});
  });

  it('links every wrong option to a barrier and moves the correct answer around', () => {
    const result = draftToLesson(draft(), paragraphs, 'en', 'pasted-abc');
    if (!result.ok) throw new Error(result.error);
    const questions = result.value.sections.flatMap((s) => [s.check, ...s.recheck]);
    for (const q of questions) {
      const correct = q.options.find((o) => o.id === q.correctOptionId);
      expect(correct?.text).toBe('The right answer');
      expect(correct?.barrier).toBeUndefined();
      expect(q.options.filter((o) => o.id !== q.correctOptionId).every((o) => o.barrier)).toBe(true);
    }
    expect(new Set(questions.map((q) => q.correctOptionId)).size).toBeGreaterThan(1);
  });

  it('repairs start numbers: first section at 0, duplicates and out-of-range ignored', () => {
    const d = draft();
    d.sections[0].startParagraph = 1;
    d.sections.push({ ...d.sections[1], startParagraph: 2 }, { ...d.sections[1], startParagraph: 99 });
    const result = draftToLesson(d, paragraphs, 'en', 'pasted-abc');
    if (!result.ok) throw new Error(result.error);
    expect(result.value.sections.map((s) => s.paragraphs.length)).toEqual([2, 2]);
  });

  it('rejects a question without exactly one correct option', () => {
    const d = draft();
    d.sections[0].check.options = d.sections[0].check.options.map((o) => ({ ...o, barrier: 'DENSITY' as const }));
    expect(draftToLesson(d, paragraphs, 'en', 'pasted-abc').ok).toBe(false);
  });
});

describe('handleAnalyze', () => {
  it('returns a validated lesson made from the pasted text', async () => {
    const d = deps([{ ok: true, value: draft() }]);
    const res = await handleAnalyze(post({ text: LESSON_TEXT, language: 'en' }), d);
    expect(res.status).toBe(200);
    expect(res.headers.get('access-control-allow-origin')).toBe('*');
    const body = (await res.json()) as { lesson: { id: string; sections: unknown[] }; cached: boolean };
    expect(body.cached).toBe(false);
    expect(body.lesson.id).toMatch(/^pasted-[0-9a-f]{12}$/);
    expect(body.lesson.sections).toHaveLength(2);
    expect(d.llm.requests[0].user).toContain('[3] Oxygen is released');
    expect(d.store.calls).toHaveLength(1);
  });

  it('answers the same text from the cache, without calling the AI or using quota', async () => {
    const store = new MemoryUsageStore();
    await handleAnalyze(post({ text: LESSON_TEXT, language: 'en' }), deps([{ ok: true, value: draft() }], store));
    const second = deps([], store);
    const res = await handleAnalyze(post({ text: LESSON_TEXT, language: 'en' }), second);
    expect(res.status).toBe(200);
    expect(((await res.json()) as { cached: boolean }).cached).toBe(true);
    expect(second.llm.requests).toHaveLength(0);
    expect(store.calls).toHaveLength(1);
  });

  it('asks again once with the problem when the first answer is not a valid lesson', async () => {
    const bad = draft();
    bad.sections[0].check.options = bad.sections[0].check.options.map((o) => ({ ...o, barrier: null }));
    const d = deps([
      { ok: true, value: bad },
      { ok: true, value: draft() },
    ]);
    const res = await handleAnalyze(post({ text: LESSON_TEXT, language: 'en' }), d);
    expect(res.status).toBe(200);
    expect(d.llm.requests).toHaveLength(2);
    expect(d.llm.requests[1].user).toContain('was rejected for this reason');
  });

  it('gives up after two invalid answers with a clear message (front end offers the demo)', async () => {
    const d = deps([
      { ok: false, reason: 'invalid', detail: 'bad json' },
      { ok: false, reason: 'truncated', detail: 'cut' },
    ]);
    const res = await handleAnalyze(post({ text: LESSON_TEXT, language: 'en' }), d);
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({
      error: { code: 'ai_failed', message: "We couldn't prepare this lesson right now. Please try again later, or use a demo lesson." },
    });
    expect(d.store.cache.size).toBe(0);
  });

  it('does not retry when the AI is down or declines', async () => {
    const down = deps([{ ok: false, reason: 'unavailable', detail: 'timeout' }]);
    expect((await handleAnalyze(post({ text: LESSON_TEXT, language: 'en' }), down)).status).toBe(502);
    expect(down.llm.requests).toHaveLength(1);
    const refused = deps([{ ok: false, reason: 'refused', detail: 'x' }]);
    expect((await handleAnalyze(post({ text: LESSON_TEXT, language: 'en' }), refused)).status).toBe(422);
  });

  it('rejects bad input before using any quota', async () => {
    const d = deps([]);
    expect((await handleAnalyze(post({ text: '', language: 'en' }), d)).status).toBe(400);
    expect((await handleAnalyze(post({ text: LESSON_TEXT, language: 'de' }), d)).status).toBe(400);
    expect((await handleAnalyze(post({ text: 'x'.repeat(8001), language: 'en' }), d)).status).toBe(400);
    const short = await handleAnalyze(post({ text: 'Too short to be a lesson.', language: 'en' }), d);
    expect(short.status).toBe(400);
    expect(((await short.json()) as { error: { code: string } }).error.code).toBe('too_short');
    expect(d.store.calls).toHaveLength(0);
  });

  it('limits each caller per hour, and the whole app per day', async () => {
    const store = new MemoryUsageStore();
    const d = { ...deps([], store), limits: { perClientPerHour: 1, dailyCap: 2 } };
    const text = (n: number) => `${LESSON_TEXT}\n\nVariant ${n}.`;
    d.llm = new FakeLlm([{ ok: true, value: draft() }, { ok: true, value: draft() }]);
    expect((await handleAnalyze(post({ text: text(1), language: 'en' }, '1.1.1.1'), d)).status).toBe(200);
    expect((await handleAnalyze(post({ text: text(2), language: 'en' }, '1.1.1.1'), d)).status).toBe(429);
    expect((await handleAnalyze(post({ text: text(3), language: 'en' }, '2.2.2.2'), d)).status).toBe(200);
    expect((await handleAnalyze(post({ text: text(4), language: 'en' }, '3.3.3.3'), d)).status).toBe(503);
  });

  it('does not call the AI when the usage check fails', async () => {
    const store = new MemoryUsageStore();
    store.failConsume = true;
    const d = deps([{ ok: true, value: draft() }], store);
    expect((await handleAnalyze(post({ text: LESSON_TEXT, language: 'en' }), d)).status).toBe(503);
    expect(d.llm.requests).toHaveLength(0);
  });

  it('handles CORS preflight and wrong methods', async () => {
    const d = { ...deps([]), allowedOrigins: ['https://edubridge.test'] };
    const preflight = await handleAnalyze(
      new Request('https://fn.test', { method: 'OPTIONS', headers: { origin: 'https://edubridge.test' } }),
      d,
    );
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get('access-control-allow-origin')).toBe('https://edubridge.test');
    expect((await handleAnalyze(new Request('https://fn.test', { method: 'GET' }), d)).status).toBe(405);
  });
});
