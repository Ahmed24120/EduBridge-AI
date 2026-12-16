import { TestBed } from '@angular/core/testing';
import { getDemoLesson } from '../demo/demo-lessons';
import { LessonFlowService } from '../flow/lesson-flow.service';
import { buildContext, ContextBuilderService } from './context-builder.service';
import { attachSource, documentLessons } from './study-document';
import { MistakeNotebook } from './mistake-notebook';
import { Conversations } from './conversations';

describe('context retrieval', () => {
  beforeEach(() => localStorage.clear());
  it('v3: sends the plan, falls back to the neighbours for a question in another script, stays in budget', () => {
    const water = getDemoLesson('water-cycle')!;
    const ar = water.sections.map((s, i) => ({
      ...s,
      paragraphs: s.adaptations.LANGUAGE!.translations.find((t) => t.lang === 'ar')!.paragraphs,
      title: ['التبخر', 'التكاثف', 'الهطول', 'التجمع'][i],
    }));
    const arabic = { ...water, language: 'ar' as const, sections: ar };
    const focus = { lesson: arabic, sectionId: ar[1].id };
    const body = buildContext(focus, 'c', "Qu'est-ce que l'évaporation ?", 'fr', 'lesson', []);
    expect(body.lessonPlan).toEqual(['1. التبخر', '2. التكاثف', '3. الهطول', '4. التجمع']);
    expect(body.relevantOriginalExcerpts.map((e) => e.sectionId)).toEqual([ar[0].id, ar[2].id]);
    const big = { ...water, sections: water.sections.map((s) => ({ ...s, paragraphs: s.paragraphs.map((p) => (p + ' ').repeat(15)) })) };
    const wide = buildContext({ lesson: big, sectionId: big.sections[0].id }, 'c', 'Compare evaporation, condensation, rain and collection', 'en', 'lesson', []);
    const size = wide.currentSectionContent.length + wide.relevantOriginalExcerpts.reduce((n, e) => n + e.text.length, 0);
    expect(size).toBeLessThanOrEqual(12_000);
  });
  it('v3: also searches the other documents of the course (an exam about the same lesson)', () => {
    const water = getDemoLesson('water-cycle')!;
    const focus = { lesson: water, sectionId: water.sections[0].id };
    const exam = {
      name: 'exam.pdf',
      text: 'Question 1. Explain what an aquifer is and how groundwater reaches it.\n\nQuestion 2. Draw the cycle.',
    };
    const body = buildContext(focus, 'c', 'What is an aquifer in the exam?', 'en', 'lesson', [], [exam]);
    expect(body.relevantOriginalExcerpts[0]).toMatchObject({ sectionId: 'doc exam.pdf', paragraph: 0 });
    expect(body.relevantOriginalExcerpts[0].text).toContain('aquifer');
    // Without the course, nothing from the exam.
    const alone = buildContext(focus, 'c', 'What is an aquifer in the exam?', 'en', 'lesson', []);
    expect(alone.relevantOriginalExcerpts.some((e) => e.text.includes('aquifer'))).toBe(false);
  });

  it('uses the active bite, preserves the mistake, and only adds relevant excerpts', async () => {
    const service = TestBed.inject(ContextBuilderService);
    const flow = TestBed.inject(LessonFlowService);
    expect(service.active()).toBeNull();
    flow.startDemo('water-cycle');
    flow.startCheck();
    const q = flow.question()!;
    const wrong = q.options.find((o) => o.barrier)!;
    flow.answer(wrong.id);
    const focus = service.active()!;
    const body = buildContext(focus, 'chat', 'Why?', 'en', 'revision', []);
    expect(body.selectedAnswer).toBe(wrong.text);
    const next = buildContext(focus, 'chat', 'What about the next section?', 'en', 'lesson', []);
    expect(next.relevantOriginalExcerpts[0].sectionId).toBe('condensation');
    expect(() =>
      buildContext(focus, 'chat', 'What about the previous section?', 'en', 'lesson', []),
    ).toThrow();
    expect(body.relevantOriginalExcerpts).toHaveLength(0);
    expect(body.relevantAttemptHistory[0].right).toBe(false);
    const history = [{ message: 'Why?', answer: 'Heat.' }];
    const more = buildContext(focus, 'chat', 'Compare with groundwater', 'fr', 'revision', history);
    expect(more.recentConversationHistory).toEqual(history);
    expect(more.relevantOriginalExcerpts.some((e) => e.sectionId === 'collection')).toBe(true);
    const saved = TestBed.inject(MistakeNotebook).mistakes()[0];
    flow.startDemo('adding-fractions');
    const revision = service.revision(saved);
    const reply = await service.send(revision, 'chat', 'Test me again', 'en', 'test', [], false);
    expect(reply.exercise?.prompt).not.toBe(q.prompt);
    const store = TestBed.inject(Conversations);
    store.append(store.start(revision), {
      at: 10,
      message: 'Test me again',
      reply,
      language: 'en',
      offline: true,
    });
    store.flush(); // v3: writes wait 400 ms; leaving the page (pagehide) writes at once
    TestBed.resetTestingModule();
    expect(TestBed.inject(Conversations).all()[0]).toMatchObject({
      lessonId: 'water-cycle',
      sectionId: 'evaporation',
    });
  });
  it('indexes a multi-lesson document and preserves only unambiguous page numbers', () => {
    const lesson = getDemoLesson('water-cycle')!;
    const source =
      '[[page 1]]\n# Water\n' +
      lesson.sections[0].paragraphs.join('\n\n') +
      '\n[[page 2]]\n# Fractions\n' +
      'Numbers. '.repeat(5000);
    const choices = documentLessons(source);
    expect(choices).toHaveLength(2);
    const linked = attachSource(lesson, choices[0], 'pdf', 0);
    expect(linked.sections[0].pages).toEqual([1, 1]);
    const body = buildContext(
      { lesson: linked, sectionId: 'evaporation' },
      'id',
      'Numbers?',
      'fr',
      'lesson',
      [],
    );
    expect(JSON.stringify(body)).not.toContain('Numbers. Numbers.');
    expect(() =>
      buildContext({ lesson: linked, sectionId: 'absent' }, 'id', 'Why?', 'en', 'lesson', []),
    ).toThrow();
  });
});
