import { describe, expect, it } from 'vitest';
import { FakeLlm, MemoryUsageStore } from '../_shared/fakes.ts';
import type { LlmOutcome } from '../_shared/llm.ts';
import { draftToLesson } from './build-lesson.ts';
import { handleAnalyze, type AnalyzeDeps } from './handler.ts';
import { splitIntoParts, splitLesson, splitParagraphs } from './paragraphs.ts';
import { MAX_LESSON_CHARS, MAX_SOURCE_CHARS } from '../_shared/models.ts';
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
    sourceLanguage: 'en',
    title: 'How plants make food',
    sections: [
      {
        title: 'Light and leaves',
        startParagraph: 0,
        keyTerms: ['photosynthesis', 'chlorophyll', 'not in the text'],
        check: question('What does chlorophyll do?'),
        more: [question('What is chlorophyll?'), question('Where does the energy come from?'), question('What colour is chlorophyll?')],
        recheck: [question('Why are leaves green?'), question('Where does the energy come from?')],
      },
      {
        title: 'Making sugar',
        startParagraph: 2,
        keyTerms: ['glucose', 'by-product'],
        check: question('What is glucose?'),
        more: [question('What does the plant make?'), question('What is released?'), question('Who breathes oxygen?')],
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
  const split = splitLesson(LESSON_TEXT);
  const paragraphs = split.paragraphs;

  it('cuts sections from the original paragraphs, word for word', () => {
    const result = draftToLesson(draft(), split, 'en', 'pasted-abc');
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
    const result = draftToLesson(draft(), split, 'en', 'pasted-abc');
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
    const result = draftToLesson(d, split, 'en', 'pasted-abc');
    if (!result.ok) throw new Error(result.error);
    expect(result.value.sections.map((s) => s.paragraphs.length)).toEqual([2, 2]);
  });

  it('rejects a question without exactly one correct option', () => {
    const d = draft();
    d.sections[0].check.options = d.sections[0].check.options.map((o) => ({ ...o, barrier: 'DENSITY' as const }));
    expect(draftToLesson(d, split, 'en', 'pasted-abc').ok).toBe(false);
  });
});

describe('Markdown in pasted text', () => {
  it('removes the marks, keeps the words, and turns "#" headings into titles', () => {
    const text = [
      '# Tenses and Forms Lesson:',
      '',
      '## The future',
      'We use **will** for *quick* decisions, see [this page](https://x.test).',
      '',
      '- first point',
      '- second point!',
      '',
      '---',
      '',
      '### Going to',
      'We use `going to` for plans.',
    ].join('\n');
    const split = splitLesson(text);
    expect(split.title).toBe('Tenses and Forms Lesson:');
    expect(split.paragraphs).toEqual([
      'We use will for quick decisions, see this page.',
      'first point. second point!',
      'We use going to for plans.',
    ]);
    expect(split.headings).toEqual(['The future', null, 'Going to']);
    expect(split.paragraphs.join(' ')).not.toMatch(/[#*`[\]]/);
  });

  it('uses the headings as section titles and the "#" title as lesson title', () => {
    const text = '# My lesson\n\n## Light\n\n' + LESSON_TEXT.split('\n\n').slice(0, 2).join('\n\n') +
      '\n\n## Sugar\n\n' + LESSON_TEXT.split('\n\n').slice(2).join('\n\n');
    const result = draftToLesson(draft(), splitLesson(text), 'en', 'pasted-abc');
    if (!result.ok) throw new Error(result.error);
    expect(result.value.title).toBe('My lesson');
    expect(result.value.sections.map((s) => s.title)).toEqual(['Light', 'Sugar']);
  });
});

describe('language of a pasted lesson (bug: English text with the Arabic button)', () => {
  it('English text sent with language "ar": the lesson is English, the AI is told so', async () => {
    const d = deps([{ ok: true, value: draft() }]);
    const res = await handleAnalyze(post({ text: LESSON_TEXT, language: 'ar' }), d);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { lesson: { language: string } };
    expect(body.lesson.language).toBe('en');
    expect(d.llm.requests[0].user).toContain('English (en)');
  });

  it('rejects Arabic questions for an English text, then asks again with the reason', async () => {
    const arabic = (): DraftQuestion => ({
      prompt: 'ماذا يفعل الكلوروفيل في الورقة؟',
      options: [
        { text: 'يلتقط ضوء الشمس', barrier: null },
        { text: 'يمتص الماء', barrier: 'VOCABULARY' },
        { text: 'يطلق الأكسجين', barrier: 'DENSITY' },
      ],
    });
    const bad = draft({ title: 'كيف تصنع النباتات غذاءها' });
    bad.sections = bad.sections.map((s) => ({ ...s, title: 'قسم', check: arabic(), recheck: [arabic(), arabic()] }));
    const d = deps([{ ok: true, value: bad }, { ok: true, value: draft() }]);
    const res = await handleAnalyze(post({ text: LESSON_TEXT, language: 'ar' }), d);
    expect(res.status).toBe(200);
    expect(d.llm.requests).toHaveLength(2);
    expect(d.llm.requests[1].user).toContain('write the title, section titles, questions and options in English');
  });

  it('Arabic text: the lesson is Arabic whatever the button or the AI says', () => {
    const text = [
      'تحتاج النباتات إلى الغذاء لكي تنمو، لكنها لا تأكل مثل الحيوانات. بدلًا من ذلك، تصنع غذاءها بنفسها في أوراقها.',
      'تمتص الجذور الماء من التربة، ثم ينتقل الماء عبر الساق حتى يصل إلى الأوراق.',
    ].join('\n\n');
    const q = (): DraftQuestion => ({
      prompt: 'كيف يحصل النبات على غذائه؟',
      options: [
        { text: 'يصنعه بنفسه', barrier: null },
        { text: 'يأكله من التربة', barrier: 'LANGUAGE' },
      ],
    });
    const d: LessonDraft = {
      sourceLanguage: 'fr',
      title: 'غذاء النبات',
      sections: [{ title: 'الغذاء', startParagraph: 0, keyTerms: [], check: q(), more: [q(), q(), q()], recheck: [q()] }],
    };
    const result = draftToLesson(d, splitLesson(text), 'fr', 'pasted-ar');
    if (!result.ok) throw new Error(result.error);
    expect(result.value.language).toBe('ar');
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
    expect((await handleAnalyze(post({ text: 'x'.repeat(MAX_SOURCE_CHARS + 1), language: 'en' }), d)).status).toBe(400);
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

/** A 60 000-character lesson: 12 chapters with a heading and 5 paragraphs each. */
function longLesson(): string {
  const chapters: string[] = ['# The water planet'];
  for (let c = 1; chapters.join('\n\n').length < MAX_SOURCE_CHARS - 6_000; c++) {
    chapters.push(`## Chapter ${c}`);
    for (let p = 1; p <= 5; p++) {
      chapters.push(`Chapter ${c}, paragraph ${p}. ` + 'Water moves between the sea, the air and the land, and it changes state as it goes. '.repeat(11).trim());
    }
  }
  return chapters.join('\n\n').slice(0, MAX_SOURCE_CHARS);
}

describe('long texts: parts of at most 8 000 characters', () => {
  const text = longLesson();

  it('a 60 000-character text gives parts under the limit, in order, with nothing lost', () => {
    expect(text.length).toBeGreaterThan(MAX_SOURCE_CHARS - 7_000);
    const whole = splitLesson(text);
    const parts = splitIntoParts(whole, MAX_LESSON_CHARS);
    expect(parts.length).toBeGreaterThanOrEqual(8);
    for (const part of parts) {
      expect(part.paragraphs.join('\n\n').length).toBeLessThanOrEqual(MAX_LESSON_CHARS);
      expect(part.title).toBe('The water planet');
    }
    expect(parts.flatMap((p) => p.paragraphs)).toEqual(whole.paragraphs);
    // Parts start at a chapter heading (the text is cut where the author cut it).
    expect(parts.slice(1).every((p) => p.headings[0]?.startsWith('Chapter'))).toBe(true);
  });

  it('a giant paragraph is cut between sentences', () => {
    const sentence = 'Rain falls on the hills and runs down to the rivers. ';
    const giant = sentence.repeat(Math.ceil((MAX_LESSON_CHARS * 2.5) / sentence.length)).trim();
    const parts = splitIntoParts({ paragraphs: [giant], headings: ['Rain'], title: null }, MAX_LESSON_CHARS);
    expect(parts.length).toBe(3);
    for (const part of parts) {
      expect(part.paragraphs.join('\n\n').length).toBeLessThanOrEqual(MAX_LESSON_CHARS);
      expect(part.paragraphs.every((p) => p.endsWith('rivers.'))).toBe(true);
    }
    expect(parts[0].headings[0]).toBe('Rain');
    expect(parts.flatMap((p) => p.paragraphs).join(' ')).toBe(giant);
  });

  it('a short text stays one part', () => {
    expect(splitIntoParts(splitLesson(LESSON_TEXT), MAX_LESSON_CHARS)).toHaveLength(1);
  });

  it('only the asked part goes to the model (one AI call), and the answer says which part of how many', async () => {
    const parts = splitIntoParts(splitLesson(text), MAX_LESSON_CHARS);
    const partDraft = draft({ sections: [{ ...draft().sections[0], startParagraph: 0 }] });

    const first = deps([{ ok: true, value: partDraft }]);
    const res = await handleAnalyze(post({ text, language: 'en' }), first);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { lesson: { title: string; sections: { paragraphs: string[] }[] }; part: unknown };
    expect(body.part).toEqual({ index: 0, count: parts.length });
    expect(body.lesson.title).toBe('The water planet');
    expect(body.lesson.sections.flatMap((s) => s.paragraphs)).toEqual(parts[0].paragraphs);
    expect(first.llm.requests).toHaveLength(1);
    expect(first.llm.requests[0].user).toContain('Chapter 1, paragraph 1.');
    expect(first.llm.requests[0].user).not.toContain('Chapter 3, paragraph 1.');

    const last = deps([{ ok: true, value: partDraft }]);
    const lastRes = await handleAnalyze(post({ text, language: 'en', part: parts.length - 1 }), last);
    const lastBody = (await lastRes.json()) as { lesson: { id: string; sections: { paragraphs: string[] }[] }; part: unknown };
    expect(lastBody.part).toEqual({ index: parts.length - 1, count: parts.length });
    expect(lastBody.lesson.sections.flatMap((s) => s.paragraphs)).toEqual(parts[parts.length - 1].paragraphs);
    expect(lastBody.lesson.id).not.toBe(((body.lesson as unknown) as { id: string }).id);
  });

  it('a part that does not exist: 400, no quota used', async () => {
    const d = deps([]);
    const res = await handleAnalyze(post({ text, language: 'en', part: 99 }), d);
    expect(res.status).toBe(400);
    expect(d.store.calls).toHaveLength(0);
  });
});

describe('v2.1: hints and "why" for wrong options (optional)', () => {
  const withHelp = (prompt: string): DraftQuestion => ({
    prompt,
    hint: '  Look at what the leaf does with light.  ',
    options: [
      { text: 'The right answer', barrier: null, why: 'should be dropped' },
      { text: 'A word mix-up', barrier: 'VOCABULARY', why: ' Chlorophyll is a pigment, not a sugar. ' },
      { text: 'A missing idea', barrier: 'MISSING_PREREQUISITE' },
    ],
  });

  it('keeps the hint and the "why" of each wrong option (trimmed); never a "why" on the right answer', () => {
    const d = draft();
    d.sections[0].check = withHelp('What does chlorophyll do?');
    const result = draftToLesson(d, splitLesson(LESSON_TEXT), 'en', 'pasted-x');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const q = result.value.sections[0].check;
    expect(q.hint).toBe('Look at what the leaf does with light.');
    const correct = q.options.find((o) => o.id === q.correctOptionId)!;
    expect(correct.why).toBeUndefined();
    expect(q.options.find((o) => o.barrier === 'VOCABULARY')?.why).toBe('Chlorophyll is a pigment, not a sugar.');
    expect(q.options.find((o) => o.barrier === 'MISSING_PREREQUISITE')?.why).toBeUndefined();
  });

  it('old answers without hints still make a valid lesson (fields are optional)', () => {
    const result = draftToLesson(draft(), splitLesson(LESSON_TEXT), 'en', 'pasted-x');
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value.sections[0].check.hint).toBeUndefined();
  });

  it('a hint or a "why" in another script than the text is dropped, and the lesson stays valid', () => {
    const d = draft();
    d.sections[0].check = {
      ...withHelp('What does chlorophyll do?'),
      hint: 'انظر إلى ما تفعله الورقة بالضوء',
      options: [
        { text: 'The right answer', barrier: null },
        { text: 'A word mix-up', barrier: 'VOCABULARY', why: 'الكلوروفيل ليس سكرًا' },
        { text: 'A missing idea', barrier: 'MISSING_PREREQUISITE', why: 'The plant needs light for this.' },
      ],
    };
    const result = draftToLesson(d, splitLesson(LESSON_TEXT), 'en', 'pasted-x');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const q = result.value.sections[0].check;
    expect(q.hint).toBeUndefined();
    expect(q.options.find((o) => o.barrier === 'VOCABULARY')?.why).toBeUndefined();
    expect(q.options.find((o) => o.barrier === 'MISSING_PREREQUISITE')?.why).toBe('The plant needs light for this.');
  });

  it('the prompt asks for a hint that does not give the answer, and a kind "why"', async () => {
    const { ANALYZE_SYSTEM_PROMPT } = await import('./prompt.ts');
    expect(ANALYZE_SYSTEM_PROMPT).toContain('WITHOUT giving the answer');
    expect(ANALYZE_SYSTEM_PROMPT).toContain('"why"');
  });
});

describe('v2.2: a quiz of 4 to 7 questions per section', () => {
  const q = (prompt: string): DraftQuestion => ({
    prompt,
    hint: 'Read the section again.',
    options: [
      { text: 'The right answer', barrier: null },
      { text: 'A word mix-up', barrier: 'VOCABULARY', why: 'Not what the word means here.' },
      { text: 'A missing idea', barrier: 'MISSING_PREREQUISITE', why: 'The section explains it differently.' },
    ],
  });

  it('quiz = check + the extra questions, ids unique, first is the check', () => {
    const d = draft();
    d.sections[0].more = [q('What does the leaf need?'), q('Where does the water come from?'), q('What is released?')];
    const result = draftToLesson(d, splitLesson(LESSON_TEXT), 'en', 'pasted-x');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const s = result.value.sections[0];
    expect(s.quiz?.length).toBe(4);
    expect(s.quiz?.[0]).toEqual(s.check);
    expect(new Set(s.quiz!.map((x) => x.id)).size).toBe(4);
    expect(s.quiz!.every((x) => x.correctOptionId)).toBe(true);
    // A section without extra questions (older answers in the cache) has no quiz: the one-question loop.
    const old = draft();
    old.sections[1].more = [];
    const oldResult = draftToLesson(old, splitLesson(LESSON_TEXT), 'en', 'pasted-y');
    expect(oldResult.ok && oldResult.value.sections[1].quiz).toBeUndefined();
  });

  it('at most 7 questions, whatever the model writes', () => {
    const d = draft();
    d.sections[0].more = Array.from({ length: 10 }, (_, i) => q(`Question ${i}?`));
    const result = draftToLesson(d, splitLesson(LESSON_TEXT), 'en', 'pasted-x');
    expect(result.ok && result.value.sections[0].quiz?.length).toBe(7);
  });

  it('the prompt asks for one question per important idea, 4 to 7 in total', async () => {
    const { ANALYZE_SYSTEM_PROMPT } = await import('./prompt.ts');
    expect(ANALYZE_SYSTEM_PROMPT).toContain('4 to 7 questions in total');
    expect(ANALYZE_SYSTEM_PROMPT).toContain('Never two questions on the same idea');
  });
});
