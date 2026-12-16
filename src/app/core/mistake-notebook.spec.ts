import { TestBed } from '@angular/core/testing';
import { getDemoLesson } from '../demo/demo-lessons';
import { LessonFlowService } from '../flow/lesson-flow.service';
import { DAY_MS } from './word-notebook';
import { MISTAKE_STORAGE_KEY, MistakeNotebook, NewMistake, historyOf, revisionStatus, practised, savedMistakeSchema } from './mistake-notebook';

const NOW = Date.UTC(2026, 11, 15, 12);
const lesson = getDemoLesson('water-cycle')!;
const mistake = (questionIndex = 0): NewMistake => {
  const section = lesson.sections[0];
  const question = section.quiz![questionIndex];
  return {
    lessonId: lesson.id,
    lessonTitle: lesson.title,
    sectionTitle: section.title,
    language: 'en',
    paragraphs: section.paragraphs,
    question,
    chosenOptionId: question.options.find((o) => o.barrier)!.id,
  };
};

describe('MistakeNotebook (Questions to fix)', () => {
  beforeEach(() => localStorage.clear());
  const store = () => TestBed.inject(MistakeNotebook);

  it('keeps a wrong answer with its question and its bite, on this device, due at once', () => {
    store().add(mistake(), NOW);
    const saved = store().mistakes()[0];
    expect(saved).toMatchObject({ id: `water-cycle|${lesson.sections[0].check.id}`, streak: 0, dueAt: NOW, sectionTitle: 'Evaporation' });
    expect(saved.paragraphs).toEqual(lesson.sections[0].paragraphs);
    const stored = JSON.parse(localStorage.getItem(MISTAKE_STORAGE_KEY)!);
    expect(savedMistakeSchema.safeParse(stored[0]).success).toBe(true);
  });

  it('the same question again is one entry (its practice starts again)', () => {
    store().add(mistake(), NOW);
    store().answer(store().mistakes()[0].id, true, NOW);
    store().add(mistake(), NOW + 5);
    expect(store().count()).toBe(1);
    expect(store().mistakes()[0].streak).toBe(0);
    expect(store().mistakes()[0].dueAt).toBe(NOW + 5);
  });

  it('right: 1, 3, then 7 days; not yet: tomorrow', () => {
    const m = { ...mistake(), id: 'x', addedAt: NOW, dueAt: NOW, streak: 0 };
    const one = practised(m, true, NOW);
    expect((one.dueAt - NOW) / DAY_MS).toBe(1);
    expect((practised(one, true, NOW).dueAt - NOW) / DAY_MS).toBe(3);
    expect((practised(practised(one, true, NOW), true, NOW).dueAt - NOW) / DAY_MS).toBe(7);
    expect(practised({ ...m, streak: 2 }, false, NOW)).toMatchObject({ streak: 0, dueAt: NOW + DAY_MS });
  });

  it('keeps every attempt through reload, correction, mastery and a later mistake', () => {
    store().add(mistake(), NOW);
    const item = store().mistakes()[0];
    for (let i = 1; i <= 3; i++) store().answer(item.id, true, NOW + i, item.question.correctOptionId);
    TestBed.resetTestingModule();
    const corrected = store().mistakes()[0];
    expect(revisionStatus(corrected)).toBe('mastered');
    expect(historyOf(corrected).map(a => a.right)).toEqual([false,true,true,true]);
    store().add(mistake(), NOW + 5);
    expect(historyOf(store().mistakes()[0])).toHaveLength(5);
    expect(revisionStatus(store().mistakes()[0])).toBe('needs_revision');
  });

  it('records a correct submission without making it due as a mistake', () => {
    const input = mistake();
    store().add({...input, chosenOptionId: input.question.correctOptionId});
    expect(store().records()).toHaveLength(1);
    expect(store().dueCount()).toBe(0);
    expect(store().count()).toBe(0);
  });

  it('broken storage or broken entries are ignored', () => {
    localStorage.setItem(MISTAKE_STORAGE_KEY, '{not json');
    expect(store().mistakes()).toEqual([]);
    TestBed.resetTestingModule();
    localStorage.setItem(MISTAKE_STORAGE_KEY, JSON.stringify([{ id: 'x' }, 3]));
    expect(TestBed.inject(MistakeNotebook).mistakes()).toEqual([]);
  });

  it('the lesson loop saves every wrong answer (quiz and re-check), never a right one', () => {
    const flow = TestBed.inject(LessonFlowService);
    flow.startDemo('water-cycle');
    flow.startCheck();
    const q1 = flow.question()!;
    flow.answer(q1.options.find((o) => o.barrier)!.id);
    flow.nextQuestion();
    flow.answer(flow.question()!.correctOptionId);
    expect(store().mistakes().map((m) => m.question.id)).toEqual([q1.id]);
    expect(store().mistakes()[0].language).toBe('en');
  });
});
