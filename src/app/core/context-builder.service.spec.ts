import { TestBed } from '@angular/core/testing';
import { getDemoLesson } from '../demo/demo-lessons';
import { LessonFlowService } from '../flow/lesson-flow.service';
import { buildContext, ContextBuilderService } from './context-builder.service';
import { attachSource, documentLessons } from './study-document';
import { MistakeNotebook } from './mistake-notebook';
import { Conversations } from './conversations';

describe('context retrieval', () => {
  beforeEach(() => localStorage.clear());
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
