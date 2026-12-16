import { Injectable, InjectionToken, computed, inject, signal } from '@angular/core';
import { AdaptationClient } from '../core/adaptation-client';
import { AiError, PART_NEEDS_INTERNET } from '../core/ai-api';
import { BarrierMapStore } from '../core/barrier-map.store';
import { MistakeNotebook } from '../core/mistake-notebook';
import { ResumePoint, ResumeStore } from '../core/resume-store';
import { getDemoLesson } from '../demo/demo-lessons';
import { BarrierType, Lesson, LookupKind } from '../shared/models';
import {
  BarrierClassifier,
  FlowEvent,
  FlowState,
  currentAdaptation,
  currentBarrier,
  currentQuestion,
  currentSection,
  adaptOrigin,
  initialState,
  lastWrongAnswer,
  quizOf,
  lookedUpWords,
  transition,
} from './lesson-flow';
import { classifyBarrier } from './classify-barrier';

/** Classifier used by the flow: the rule-based one (also for pasted lessons, see PROGRESS.md « Décisions »). */
export const BARRIER_CLASSIFIER = new InjectionToken<BarrierClassifier>('BARRIER_CLASSIFIER', {
  providedIn: 'root',
  factory: () => classifyBarrier,
});

/**
 * Holds the lesson in progress for the screens. All logic lives in the pure `transition`
 * function (lesson-flow.ts); this service only keeps the state in a signal.
 */
@Injectable({ providedIn: 'root' })
export class LessonFlowService {
  private readonly classify = inject(BARRIER_CLASSIFIER);
  private readonly mapStore = inject(BarrierMapStore);
  private readonly resumeStore = inject(ResumeStore);
  private readonly mistakes = inject(MistakeNotebook);
  private readonly adaptationClient = inject(AdaptationClient);
  private readonly stateSignal = signal<FlowState | null>(null);
  private readonly loadStatus = signal<'idle' | 'loading' | 'failed'>('idle');
  private readonly loadError = signal('');
  /** Ignores answers that arrive after the student has moved on. */
  private requestId = 0;

  /** Null until a lesson is started. */
  readonly state = this.stateSignal.asReadonly();

  readonly phase = computed(() => this.stateSignal()?.phase ?? null);
  readonly lesson = computed(() => this.stateSignal()?.lesson ?? null);
  readonly section = computed(() => this.select(currentSection));
  readonly question = computed(() => this.select(currentQuestion));
  readonly adaptation = computed(() => this.select(currentAdaptation));
  readonly barrier = computed(() => this.select(currentBarrier));
  /** After a wrong answer: the question and the chosen option (for "Why not this answer"). */
  readonly lastWrongAnswer = computed(() => this.select(lastWrongAnswer));
  /** v2.2 quiz of the current bite: its questions, position and answers. */
  readonly quiz = computed(() => {
    const state = this.stateSignal();
    if (!state) return null;
    const questions = quizOf(currentSection(state));
    return { questions, index: state.quizIndex, answers: state.quizAnswers, active: questions.length > 1 };
  });
  readonly adaptOrigin = computed(() => this.select(adaptOrigin));
  readonly entries = computed(() => this.stateSignal()?.entries ?? []);
  /** For a pasted lesson, the adaptation is fetched when the student needs it. */
  readonly adaptationStatus = this.loadStatus.asReadonly();
  /** Message for the student when the adaptation could not be prepared. */
  readonly adaptationError = this.loadError.asReadonly();
  /** The other explanation could not be prepared because there is no connection (progress is saved). */
  readonly adaptationOffline = signal(false);
  readonly progress = computed(() => {
    const state = this.stateSignal();
    return state ? { current: state.sectionIndex + 1, total: state.lesson.sections.length } : null;
  });

  start(lesson: Lesson): void {
    this.requestId++;
    this.loadStatus.set('idle');
    const state = initialState(lesson);
    this.stateSignal.set(state);
    this.rememberPlace(state);
  }

  /** Continues a lesson where the student left it (the start of that bite). */
  resume(point: ResumePoint): void {
    this.requestId++;
    this.loadStatus.set('idle');
    const initial: FlowState = { ...initialState(point.lesson), sectionIndex: point.sectionIndex, entries: point.entries };
    const state = restoreQuiz(initial,point.quiz);
    this.stateSignal.set(state);
    this.rememberPlace(state);
  }

  /** Starts a bundled demo lesson. Returns false if the id is unknown. */
  startDemo(id: string): boolean {
    const lesson = getDemoLesson(id);
    if (!lesson) {
      return false;
    }
    this.start(lesson);
    return true;
  }

  /** A word or sentence looked up in a bubble: a DETECT signal for the classifier. */
  lookUp(term: string, kind: LookupKind): void {
    this.dispatch({ type: 'WORD_LOOKED_UP', term, kind });
  }

  notUnderstood(reason: BarrierType): void {
    this.dispatch({ type: 'NOT_UNDERSTOOD', reason });
  }

  startCheck(): void {
    this.dispatch({ type: 'START_CHECK' });
  }

  answer(optionId: string): void {
    this.dispatch({ type: 'ANSWER', optionId });
  }

  tryAgain(): void {
    this.dispatch({ type: 'TRY_AGAIN' });
  }

  next(): void {
    this.dispatch({ type: 'NEXT' });
  }

  /** v2.2 quiz: go on after the feedback of one question. */
  nextQuestion(): void {
    this.dispatch({ type: 'NEXT_QUESTION' });
  }

  /** After a failure, asks the AI service again for the current adaptation. */
  retryAdaptation(): void {
    this.ensureAdaptation();
  }

  private dispatch(event: FlowEvent): void {
    const state = this.stateSignal();
    if (!state) return;
    const next = transition(state, event, this.classify);
    this.stateSignal.set(next);
    // Only accepted submissions reach the local attempt journal.
    if (event.type === 'ANSWER' && next !== state) {
      const question = currentQuestion(state);
      if (question) {
        const section = currentSection(state);
        this.mistakes.add({
          documentId: state.lesson.documentId,
          lessonId: state.lesson.id,
          lessonTitle: state.lesson.title,
          sectionId: section.id,
          sectionTitle: section.title,
          language: state.lesson.language,
          paragraphs: [...section.paragraphs],
          question,
          chosenOptionId: event.optionId,
        });
      }
    }
    // Each finished section updates the barrier map saved on this device.
    if (next.entries !== state.entries) {
      // A bite that is still hard keeps its question, for "Questions to revisit" in Insights.
      const entries = next.entries.map((entry) => {
        if (entry.status !== 'still-hard') return entry;
        const question = next.lesson.sections.find((section) => section.id === entry.sectionId)?.check.prompt;
        return question ? { ...entry, question } : entry;
      });
      this.mapStore.save({ lessonId: next.lesson.id, lessonTitle: next.lesson.title, entries });
    }
    if (next.sectionIndex !== state.sectionIndex || next.phase === 'map' ||
        next.phase === 'answered' || next.phase === 'check') {
      this.rememberPlace(next);
    }
    if (next.phase !== state.phase || next.tried !== state.tried) {
      this.ensureAdaptation();
    }
  }

  /** "Continue where you left off": saved at each new bite, forgotten when the lesson is finished. */
  private rememberPlace(state: FlowState): void {
    if (state.phase === 'map') {
      this.resumeStore.clear();
    } else {
      this.resumeStore.save(state.lesson, state.sectionIndex, state.entries, Date.now(), state);
    }
  }

  /** In the ADAPT phase of a pasted lesson, fetches the missing adaptation (demo lessons have theirs). */
  private ensureAdaptation(): void {
    const state = this.stateSignal();
    const barrier = state ? currentBarrier(state) : null;
    if (!state || state.phase !== 'adapt' || !barrier || currentAdaptation(state)) {
      this.requestId++;
      this.loadStatus.set('idle');
      return;
    }
    const section = currentSection(state);
    const id = ++this.requestId;
    this.loadStatus.set('loading');
    this.adaptationOffline.set(false);
    this.adaptationClient.fetch(section, barrier, state.lesson.language, lookedUpWords(state)).then(
      (adaptation) => {
        if (id !== this.requestId) return;
        this.loadStatus.set('idle');
        this.dispatch({ type: 'ADAPTATION_LOADED', sectionId: section.id, adaptation });
      },
      (error: unknown) => {
        if (id !== this.requestId) return;
        const offline = error instanceof AiError && error.kind === 'offline';
        this.adaptationOffline.set(offline);
        this.loadError.set(
          offline
            ? PART_NEEDS_INTERNET
            : error instanceof AiError
              ? error.message
              : 'The AI service is not available right now. You can still use a demo lesson.',
        );
        this.loadStatus.set('failed');
      },
    );
  }

  private select<T>(selector: (state: FlowState) => T): T | null {
    const state = this.stateSignal();
    return state ? selector(state) : null;
  }
}

// Replay only validated quiz transitions. This does not write duplicate attempts.
function restoreQuiz(initial:FlowState, quiz:ResumePoint['quiz']):FlowState {
  if (!quiz) return initial;
  let state = transition({...initial,lookups:quiz.lookups},{type:'START_CHECK'});
  for (const [index,answer] of quiz.answers.entries()) {
    if (state.phase !== 'check' || currentQuestion(state)?.id !== answer.questionId) return initial;
    state = transition(state,{type:'ANSWER', optionId:answer.optionId});
    if (state.phase !== 'answered') return initial;
    if (quiz.phase === 'check' || index+1 < quiz.answers.length) state=transition(state,{type:'NEXT_QUESTION'});
  }
  return state.phase === quiz.phase ? state : initial;
}
