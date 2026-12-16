import { TestBed } from '@angular/core/testing';
import { LessonFlowService } from '../flow/lesson-flow.service';
import { getDemoLesson } from '../demo/demo-lessons';
import { passBite } from '../flow/testing';
import { RESUME_STORAGE_KEY, ResumeStore } from './resume-store';

const pasted = () => ({ ...getDemoLesson('water-cycle')!, id: 'pasted-abc', source: 'pasted' as const });

describe('ResumeStore', () => {
  beforeEach(() => localStorage.clear());
  const store = () => TestBed.inject(ResumeStore);

  it('nothing saved: nothing to continue', () => {
    expect(store().load()).toBeNull();
  });

  it('a demo lesson is saved by id only (no lesson text), and read again from the app', () => {
    store().save(getDemoLesson('water-cycle')!, 0, [], 1000);
    const raw = JSON.parse(localStorage.getItem(RESUME_STORAGE_KEY)!);
    expect(raw.lesson).toBeUndefined();
    expect(raw).toMatchObject({ version: 1, lessonId: 'water-cycle', source: 'demo', sectionIndex: 0, savedAt: 1000 });
    expect(store().load()?.lesson.title).toBe('The water cycle');
  });

  it('a pasted lesson keeps its content on this device, and comes back valid', () => {
    store().save(pasted(), 0, []);
    expect(store().load()?.lesson.id).toBe('pasted-abc');
    expect(store().load()?.lesson.sections.length).toBe(4);
  });

  it('keeps the barrier map so far', () => {
    const entries = [{ sectionId: 's1', sectionTitle: 'Water changes state', barriers: [], status: 'no-barrier' as const }];
    store().save(getDemoLesson('water-cycle')!, 1, entries);
    expect(store().load()).toMatchObject({ sectionIndex: 1, entries });
  });

  it('ignores anything that is not valid (bad JSON, unknown demo, wrong bite, wrong entries)', () => {
    const lesson = getDemoLesson('water-cycle')!;
    localStorage.setItem(RESUME_STORAGE_KEY, '{not json');
    expect(store().load()).toBeNull();
    localStorage.setItem(RESUME_STORAGE_KEY, JSON.stringify({ version: 1, lessonId: 'nope', source: 'demo', sectionIndex: 0, entries: [], savedAt: 1 }));
    expect(store().load()).toBeNull();
    localStorage.setItem(RESUME_STORAGE_KEY, JSON.stringify({ version: 1, lessonId: 'water-cycle', source: 'demo', sectionIndex: 99, entries: [], savedAt: 1 }));
    expect(store().load()).toBeNull();
    // Bite 2 needs 2 finished entries before it.
    localStorage.setItem(RESUME_STORAGE_KEY, JSON.stringify({ version: 1, lessonId: lesson.id, source: 'demo', sectionIndex: 2, entries: [], savedAt: 1 }));
    expect(store().load()).toBeNull();
    localStorage.setItem(RESUME_STORAGE_KEY, JSON.stringify({ version: 1, lessonId: 'pasted-x', source: 'pasted', lesson: { title: 'broken' }, sectionIndex: 0, entries: [], savedAt: 1 }));
    expect(store().load()).toBeNull();
  });

  it('clear forgets the place', () => {
    store().save(getDemoLesson('water-cycle')!, 0, []);
    store().clear();
    expect(store().load()).toBeNull();
  });
});

describe('Lesson flow and "Continue where you left off"', () => {
  beforeEach(() => localStorage.clear());

  it('starting a lesson saves the place; each new bite updates it', () => {
    const flow = TestBed.inject(LessonFlowService);
    const resume = TestBed.inject(ResumeStore);
    flow.startDemo('water-cycle');
    expect(resume.load()).toMatchObject({ sectionIndex: 0, entries: [] });
    passBite(flow);
    expect(resume.load()?.sectionIndex).toBe(1);
    expect(resume.load()?.entries).toHaveLength(1);
  });

  it('restores completed answers at the next question after reload', () => {
    const flow=TestBed.inject(LessonFlowService);
    flow.startDemo('water-cycle');
    flow.startCheck();
    flow.answer('b');
    flow.nextQuestion();
    TestBed.resetTestingModule();
    const restored=TestBed.inject(LessonFlowService);
    restored.resume(TestBed.inject(ResumeStore).load()!);
    expect(restored.phase()).toBe('check');
    expect(restored.quiz()?.index).toBe(1);
    expect(restored.quiz()?.answers).toEqual([{questionId:'evaporation-check',optionId:'b',correct:false}]);
  });

  it('finishing the lesson forgets the place (the barrier map keeps the result)', () => {
    const flow = TestBed.inject(LessonFlowService);
    flow.startDemo('adding-fractions');
    for (let i = 0; i < 3; i++) passBite(flow);
    expect(flow.phase()).toBe('map');
    expect(TestBed.inject(ResumeStore).load()).toBeNull();
  });

  it('resume() starts again from the start of that bite, with the map so far', () => {
    const flow = TestBed.inject(LessonFlowService);
    flow.startDemo('water-cycle');
    passBite(flow);
    passBite(flow);
    const point = TestBed.inject(ResumeStore).load()!;

    TestBed.resetTestingModule();
    const fresh = TestBed.inject(LessonFlowService);
    fresh.resume(point);
    expect(fresh.phase()).toBe('read');
    expect(fresh.progress()).toEqual({ current: 3, total: 4 });
    expect(fresh.entries()).toHaveLength(2);
    // The rest of the lesson works, and the map has all the bites at the end.
    passBite(fresh);
    passBite(fresh);
    expect(fresh.phase()).toBe('map');
    expect(fresh.entries()).toHaveLength(4);
  });
});
