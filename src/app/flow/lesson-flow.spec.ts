import { getDemoLesson } from '../demo/demo-lessons';
import { TestBed } from '@angular/core/testing';
import { Lesson, Question, parseLesson } from '../shared/models';
import {
  FlowEvent,
  FlowState,
  currentAdaptation,
  currentBarrier,
  currentQuestion,
  initialState,
  simpleClassifier,
  transition,
  lastWrongAnswer,
  adaptOrigin,
  currentSection,
  quizOf,
} from './lesson-flow';
import { BARRIER_CLASSIFIER, LessonFlowService } from './lesson-flow.service';
import { answerQuiz } from './testing';
import { classifyBarrier } from './classify-barrier';
import { AdaptationClient } from '../core/adaptation-client';
import { AiError } from '../core/ai-api';

function question(id: string): Question {
  return {
    id,
    prompt: `Question ${id}?`,
    options: [
      { id: 'ok', text: 'Right' },
      { id: 'voc', text: 'Wrong (words)', barrier: 'VOCABULARY' },
      { id: 'den', text: 'Wrong (dense)', barrier: 'DENSITY' },
    ],
    correctOptionId: 'ok',
  };
}

/** Section 1 has all 4 adaptations; section 2 only VOCABULARY. */
function fixture(): Lesson {
  const lesson: Lesson = {
    id: 'test',
    title: 'Test lesson',
    language: 'en',
    source: 'demo',
    sections: [
      {
        id: 's1',
        title: 'One',
        paragraphs: ['Alpha beta gamma.'],
        keyTerms: ['beta'],
        check: question('s1-c'),
        recheck: [question('s1-r1'), question('s1-r2')],
        adaptations: {
          VOCABULARY: { type: 'VOCABULARY', paragraphs: ['Simple.'], glossary: [{ term: 'beta', definition: 'b' }] },
          LANGUAGE: { type: 'LANGUAGE', translations: [{ lang: 'fr', paragraphs: ['Alpha bêta gamma.'] }] },
          MISSING_PREREQUISITE: { type: 'MISSING_PREREQUISITE', concept: 'c', explanation: 'e', example: 'x' },
          DENSITY: { type: 'DENSITY', steps: ['a', 'b'] },
        },
      },
      {
        id: 's2',
        title: 'Two',
        paragraphs: ['Delta.'],
        keyTerms: [],
        check: question('s2-c'),
        recheck: [question('s2-r1'), question('s2-r2')],
        adaptations: {
          VOCABULARY: { type: 'VOCABULARY', paragraphs: ['Easy delta.'], glossary: [{ term: 'delta', definition: 'd' }] },
        },
      },
    ],
  };
  // The fixture itself must be a valid lesson.
  const parsed = parseLesson(lesson);
  if (!parsed.ok) throw new Error(parsed.error);
  return parsed.value;
}

function run(events: FlowEvent[], state: FlowState = initialState(fixture())): FlowState {
  return events.reduce((s, e) => transition(s, e), state);
}

const START: FlowEvent = { type: 'START_CHECK' };
const answer = (optionId: string): FlowEvent => ({ type: 'ANSWER', optionId });
const TRY: FlowEvent = { type: 'TRY_AGAIN' };
const NEXT: FlowEvent = { type: 'NEXT' };

describe('lesson flow state machine', () => {
  it('starts on READ of the first section with empty signals', () => {
    const s = initialState(fixture());
    expect(s.phase).toBe('read');
    expect(s.sectionIndex).toBe(0);
    expect(s.lookups).toEqual([]);
    expect(s.entries).toEqual([]);
  });

  it('records each looked-up word once per kind (signal b), in any phase but the map', () => {
    const look = (term: string, kind: 'translation' | 'meaning' | 'sentence'): FlowEvent => ({ type: 'WORD_LOOKED_UP', term, kind });
    const s1 = run([look('beta', 'translation'), look('Beta', 'translation'), look('beta', 'meaning')]);
    expect(s1.lookups).toEqual([
      { term: 'beta', kind: 'translation' },
      { term: 'beta', kind: 'meaning' },
    ]);
    const inCheck = run([START, look('alpha', 'sentence')]);
    expect(inCheck.lookups).toEqual([{ term: 'alpha', kind: 'sentence' }]);
    // A new section starts with no signal.
    expect(run([look('beta', 'meaning'), START, answer('ok'), NEXT]).lookups).toEqual([]);
  });

  it('looked-up words are signals for the classifier, weaker than the student\'s own reason', () => {
    const look = (term: string, kind: 'translation' | 'meaning'): FlowEvent => ({ type: 'WORD_LOOKED_UP', term, kind });
    const stuck = [look('beta', 'translation'), look('gamma', 'translation'), { type: 'NOT_UNDERSTOOD', reason: 'DENSITY' } as FlowEvent];
    // LANGUAGE = 2 (two translations) < DENSITY = 3 (reason): the reason still wins.
    expect(currentBarrier(stuck.reduce((s, e) => transition(s, e, classifyBarrier), initialState(fixture())))).toBe('DENSITY');
  });

  it('READ → CHECK shows the check question', () => {
    const s = run([START]);
    expect(s.phase).toBe('check');
    expect(currentQuestion(s)?.id).toBe('s1-c');
  });

  it('CHECK correct → passed with a "no-barrier" entry, then NEXT section', () => {
    const passed = run([START, answer('ok')]);
    expect(passed.phase).toBe('passed');
    expect(passed.entries).toEqual([{ sectionId: 's1', sectionTitle: 'One', barriers: [], status: 'no-barrier' }]);

    const next = run([NEXT], passed);
    expect(next.phase).toBe('read');
    expect(next.sectionIndex).toBe(1);
    expect(next.entries.length).toBe(1);
    expect(next.tried).toEqual([]);
  });

  it('CHECK wrong → ADAPT for the barrier linked to the wrong option', () => {
    const s = run([START, answer('voc')]);
    expect(s.phase).toBe('adapt');
    expect(currentBarrier(s)).toBe('VOCABULARY');
    expect(currentAdaptation(s)?.type).toBe('VOCABULARY');
    expect(s.lastOptionId).toBe('voc');
  });

  it('READ "I didn\'t get this" + reason → ADAPT for that reason', () => {
    const s = run([{ type: 'NOT_UNDERSTOOD', reason: 'LANGUAGE' }]);
    expect(s.phase).toBe('adapt');
    expect(currentAdaptation(s)?.type).toBe('LANGUAGE');
  });

  it('simple classifier: reason first, then wrong option, then marked words, skipping tried ones', () => {
    const base = { wrongOptionBarrier: null, lookups: [], reportedReason: null, tried: [] };
    expect(simpleClassifier({ ...base, reportedReason: 'LANGUAGE', wrongOptionBarrier: 'DENSITY' })).toBe('LANGUAGE');
    expect(simpleClassifier({ ...base, wrongOptionBarrier: 'DENSITY', lookups: [{ term: 'beta', kind: 'meaning' }] })).toBe('DENSITY');
    expect(simpleClassifier({ ...base, lookups: [{ term: 'beta', kind: 'meaning' }] })).toBe('VOCABULARY');
    expect(simpleClassifier({ ...base, lookups: [{ term: 'beta', kind: 'translation' }] })).toBe('LANGUAGE');
    expect(simpleClassifier({ ...base, wrongOptionBarrier: 'DENSITY', tried: ['DENSITY'] })).toBeNull();
    expect(simpleClassifier(base)).toBeNull();
  });

  it('ADAPT → RECHECK uses the first re-check question; correct → cleared', () => {
    const recheck = run([START, answer('voc'), TRY]);
    expect(recheck.phase).toBe('recheck');
    expect(currentQuestion(recheck)?.id).toBe('s1-r1');

    const cleared = run([answer('ok')], recheck);
    expect(cleared.phase).toBe('cleared');
    expect(cleared.entries.at(-1)).toEqual({
      sectionId: 's1',
      sectionTitle: 'One',
      barriers: ['VOCABULARY'],
      status: 'cleared',
    });
  });

  it('RECHECK wrong → another strategy, never the same one twice', () => {
    const s = run([START, answer('voc'), TRY, answer('voc')]);
    expect(s.phase).toBe('adapt');
    expect(s.tried.length).toBe(2);
    expect(s.tried[0]).toBe('VOCABULARY');
    expect(s.tried[1]).not.toBe('VOCABULARY');

    const r2 = run([TRY], s);
    expect(currentQuestion(r2)?.id).toBe('s1-r2');
  });

  it('RECHECK wrong uses the new wrong option barrier when it is untried', () => {
    const s = run([START, answer('voc'), TRY, answer('den')]);
    expect(s.tried).toEqual(['VOCABULARY', 'DENSITY']);
  });

  it('fail → fail → fail: when re-check questions run out the section is "still hard"', () => {
    const s = run([START, answer('voc'), TRY, answer('den'), TRY, answer('voc')]);
    expect(s.phase).toBe('still-hard');
    expect(s.entries.at(-1)).toEqual({
      sectionId: 's1',
      sectionTitle: 'One',
      barriers: ['VOCABULARY', 'DENSITY'],
      status: 'still-hard',
    });
  });

  it('falls back to an available adaptation when the classifier suggests a missing one', () => {
    const s2 = run([START, answer('ok'), NEXT, START, answer('den')]);
    expect(s2.sectionIndex).toBe(1);
    expect(s2.phase).toBe('adapt');
    expect(currentBarrier(s2)).toBe('VOCABULARY');
  });

  it('is "still hard" when no untried adaptation is left', () => {
    const s2 = run([START, answer('ok'), NEXT, START, answer('voc'), TRY, answer('den')]);
    expect(s2.phase).toBe('still-hard');
    expect(s2.entries.at(-1)?.barriers).toEqual(['VOCABULARY']);
  });

  it('NEXT after the last section → MAP with one entry per section', () => {
    const s = run([START, answer('ok'), NEXT, START, answer('voc'), TRY, answer('ok'), NEXT]);
    expect(s.phase).toBe('map');
    expect(s.entries.map((e) => [e.sectionId, e.status])).toEqual([
      ['s1', 'no-barrier'],
      ['s2', 'cleared'],
    ]);
  });

  it('ignores events that do not fit the current phase', () => {
    const read = initialState(fixture());
    expect(transition(read, answer('ok'))).toBe(read);
    expect(transition(read, NEXT)).toBe(read);
    expect(transition(read, TRY)).toBe(read);

    const check = run([START]);
    expect(transition(check, answer('does-not-exist'))).toBe(check);
    expect(transition(check, { type: 'NOT_UNDERSTOOD', reason: 'DENSITY' })).toBe(check);
  });

  it('never mutates the previous state', () => {
    const before = run([START]);
    const snapshot = JSON.stringify(before);
    transition(before, answer('voc'));
    expect(JSON.stringify(before)).toBe(snapshot);
  });
});

/** Same lesson, pasted: no adaptation yet (the AI service makes them on demand). */
function pasted(): Lesson {
  const lesson = fixture();
  return { ...lesson, source: 'pasted', sections: lesson.sections.map((s) => ({ ...s, adaptations: {} })) };
}

describe('pasted lessons (adaptations made on demand)', () => {
  it('goes to ADAPT even without a ready adaptation, then stores the one that arrives', () => {
    const adapt = run([START, answer('den')], initialState(pasted()));
    expect(adapt.phase).toBe('adapt');
    expect(currentBarrier(adapt)).toBe('DENSITY');
    expect(currentAdaptation(adapt)).toBeNull();

    const loaded = transition(adapt, {
      type: 'ADAPTATION_LOADED',
      sectionId: 's1',
      adaptation: { type: 'DENSITY', steps: ['a', 'b'] },
    });
    expect(loaded.phase).toBe('adapt');
    expect(currentAdaptation(loaded)).toEqual({ type: 'DENSITY', steps: ['a', 'b'] });
    expect(adapt.lesson.sections[0].adaptations).toEqual({}); // previous state untouched
  });

  it('still tries a new strategy after a new failure, and ends "still hard" when no question is left', () => {
    const s = run([START, answer('den'), TRY, answer('voc'), TRY, answer('voc')], initialState(pasted()));
    expect(s.tried).toEqual(['DENSITY', 'VOCABULARY']);
    expect(s.phase).toBe('still-hard');
  });

  it('ignores an adaptation for an unknown section', () => {
    const adapt = run([START, answer('den')], initialState(pasted()));
    const same = transition(adapt, { type: 'ADAPTATION_LOADED', sectionId: 'nope', adaptation: { type: 'DENSITY', steps: ['a', 'b'] } });
    expect(same).toBe(adapt);
  });
});

describe('LessonFlowService', () => {
  it('starts a demo lesson and exposes the current section and progress', () => {
    const flow = TestBed.inject(LessonFlowService);
    expect(flow.startDemo('unknown')).toBe(false);
    expect(flow.phase()).toBeNull();

    expect(flow.startDemo('water-cycle')).toBe(true);
    expect(flow.phase()).toBe('read');
    expect(flow.section()?.id).toBe('evaporation');
    expect(flow.progress()).toEqual({ current: 1, total: 4 });
  });

  it('runs the loop on a demo lesson: quiz with a wrong answer → adaptation → re-check → cleared', () => {
    const flow = TestBed.inject(LessonFlowService);
    flow.startDemo('water-cycle');
    flow.startCheck();
    answerQuiz(flow, 'MISSING_PREREQUISITE');
    expect(flow.phase()).toBe('adapt');
    expect(flow.adaptation()?.type).toBe('MISSING_PREREQUISITE');

    flow.tryAgain();
    flow.answer(flow.question()!.correctOptionId);
    expect(flow.phase()).toBe('cleared');
    expect(flow.entries()[0].status).toBe('cleared');
  });

  it('uses the classifier provided through BARRIER_CLASSIFIER', () => {
    TestBed.configureTestingModule({
      providers: [{ provide: BARRIER_CLASSIFIER, useValue: () => 'DENSITY' }],
    });
    const flow = TestBed.inject(LessonFlowService);
    flow.start(fixture());
    flow.startCheck();
    flow.answer('voc');
    expect(flow.barrier()).toBe('DENSITY');
  });

  it('offline mode: no connection while another explanation is prepared → « This part needs internet… », progress kept, retry works', async () => {
    const fetchAdaptation = vi
      .fn()
      .mockRejectedValueOnce(new AiError('offline', "You're offline. Try again when you're back online."))
      .mockResolvedValueOnce({ type: 'DENSITY', steps: ['a', 'b'] });
    TestBed.configureTestingModule({ providers: [{ provide: AdaptationClient, useValue: { fetch: fetchAdaptation } }] });
    const flow = TestBed.inject(LessonFlowService);
    flow.start(pasted());
    flow.startCheck();
    flow.answer('den');
    await Promise.resolve();
    await Promise.resolve();
    expect(flow.adaptationStatus()).toBe('failed');
    expect(flow.adaptationOffline()).toBe(true);
    expect(flow.adaptationError()).toBe('This part needs internet. Your progress is saved. You can review what you already have.');
    expect(flow.phase()).toBe('adapt'); // nothing was lost
    flow.retryAdaptation();
    expect(flow.adaptationOffline()).toBe(false);
    await Promise.resolve();
    await Promise.resolve();
    expect(flow.adaptation()).toEqual({ type: 'DENSITY', steps: ['a', 'b'] });
  });

  it('pasted lesson: fetches the adaptation when needed, reports a failure, and can retry', async () => {
    const fetchAdaptation = vi
      .fn()
      .mockRejectedValueOnce(new AiError('unavailable', 'The AI service is not available right now.'))
      .mockResolvedValueOnce({ type: 'DENSITY', steps: ['a', 'b'] });
    TestBed.configureTestingModule({
      providers: [{ provide: AdaptationClient, useValue: { fetch: fetchAdaptation } }],
    });
    const flow = TestBed.inject(LessonFlowService);
    flow.start(pasted());
    flow.startCheck();
    flow.answer('den');
    expect(flow.phase()).toBe('adapt');
    expect(flow.adaptationStatus()).toBe('loading');
    expect(fetchAdaptation).toHaveBeenCalledWith(expect.objectContaining({ id: 's1' }), 'DENSITY', 'en', []);

    await Promise.resolve();
    await Promise.resolve();
    expect(flow.adaptationStatus()).toBe('failed');
    expect(flow.adaptationError()).toBe('The AI service is not available right now.');

    flow.retryAdaptation();
    expect(flow.adaptationStatus()).toBe('loading');
    await Promise.resolve();
    await Promise.resolve();
    expect(flow.adaptationStatus()).toBe('idle');
    expect(flow.adaptation()).toEqual({ type: 'DENSITY', steps: ['a', 'b'] });
  });

  it('demo lesson: never calls the AI service', () => {
    const fetchAdaptation = vi.fn();
    TestBed.configureTestingModule({ providers: [{ provide: AdaptationClient, useValue: { fetch: fetchAdaptation } }] });
    const flow = TestBed.inject(LessonFlowService);
    flow.start(fixture());
    flow.startCheck();
    flow.answer('den');
    expect(flow.adaptation()?.type).toBe('DENSITY');
    expect(fetchAdaptation).not.toHaveBeenCalled();
  });

  describe('lastWrongAnswer (v2.1)', () => {
    it('after a wrong check answer: the check question and the chosen option', () => {
      let s = transition(initialState(fixture()), { type: 'START_CHECK' });
      const wrong = s.lesson.sections[0].check.options.find((o) => o.barrier)!;
      s = transition(s, { type: 'ANSWER', optionId: wrong.id });
      expect(s.phase).toBe('adapt');
      expect(lastWrongAnswer(s)).toEqual({ question: s.lesson.sections[0].check, option: wrong });
    });

    it('after a wrong re-check: that re-check question; after "I didn\'t get this": null; outside ADAPT: null', () => {
      let s = transition(initialState(fixture()), { type: 'NOT_UNDERSTOOD', reason: 'VOCABULARY' });
      expect(lastWrongAnswer(s)).toBeNull();
      s = transition(s, { type: 'TRY_AGAIN' });
      expect(lastWrongAnswer(s)).toBeNull();
      const recheck = s.lesson.sections[0].recheck[0];
      const wrong = recheck.options.find((o) => o.barrier && o.barrier !== 'VOCABULARY') ?? recheck.options.find((o) => o.barrier)!;
      s = transition(s, { type: 'ANSWER', optionId: wrong.id });
      if (s.phase === 'adapt') {
        expect(lastWrongAnswer(s)).toEqual({ question: recheck, option: wrong });
      } else {
        expect(lastWrongAnswer(s)).toBeNull();
      }
    });
  });

  describe('v2.2 quiz mode', () => {
    const quizLesson = () => {
      const l = getDemoLesson('water-cycle')!;
      return l;
    };

    it('each answer shows its feedback ("answered"); NEXT_QUESTION moves on; all right → passed', () => {
      let s = transition(initialState(quizLesson()), { type: 'START_CHECK' });
      const quiz = quizOf(currentSection(s));
      expect(quiz.length).toBeGreaterThanOrEqual(4);
      for (const question of quiz) {
        expect(s.phase).toBe('check');
        expect(currentQuestion(s)?.id).toBe(question.id);
        s = transition(s, { type: 'ANSWER', optionId: question.correctOptionId });
        expect(s.phase).toBe('answered');
        expect(s.quizAnswers.at(-1)).toEqual({ questionId: question.id, optionId: question.correctOptionId, correct: true });
        s = transition(s, { type: 'NEXT_QUESTION' });
      }
      expect(s.phase).toBe('passed');
      expect(s.entries.at(-1)?.status).toBe('no-barrier');
    });

    it('wrong answers do not stop the quiz; at the end the barrier most wrong answers point to is adapted', () => {
      let s = transition(initialState(quizLesson()), { type: 'START_CHECK' });
      const quiz = quizOf(currentSection(s));
      // Two wrong answers pointing to VOCABULARY when possible, the rest right.
      let wrongs = 0;
      for (const q of quiz) {
        const voc = q.options.find((o) => o.barrier === 'VOCABULARY');
        s = transition(s, { type: 'ANSWER', optionId: voc && wrongs < 2 ? voc.id : q.correctOptionId });
        if (voc && wrongs < 2) wrongs++;
        s = transition(s, { type: 'NEXT_QUESTION' });
      }
      expect(wrongs).toBe(2);
      expect(s.phase).toBe('adapt');
      expect(s.tried).toEqual(['VOCABULARY']);
      expect(adaptOrigin(s)).toBe('quiz');
      // Each wrong answer already had its feedback: no "Why not" box at the first adaptation.
      expect(lastWrongAnswer(s)).toBeNull();
    });

    it('a section without a quiz keeps the old loop (wrong answer → adapt at once)', () => {
      let s = transition(initialState(fixture()), { type: 'START_CHECK' });
      s = transition(s, { type: 'ANSWER', optionId: 'voc' });
      expect(s.phase).toBe('adapt');
      expect(s.quizAnswers).toEqual([]);
    });

    it('NEXT_QUESTION is ignored outside the feedback', () => {
      const s = transition(initialState(quizLesson()), { type: 'START_CHECK' });
      expect(transition(s, { type: 'NEXT_QUESTION' })).toBe(s);
    });
  });
});
