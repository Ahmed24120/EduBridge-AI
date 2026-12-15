import { Injectable, InjectionToken, computed, inject, signal } from '@angular/core';
import { BarrierMapStore } from '../core/barrier-map.store';
import { getDemoLesson } from '../demo/demo-lessons';
import { BarrierType, Lesson } from '../shared/models';
import {
  BarrierClassifier,
  FlowEvent,
  FlowState,
  currentAdaptation,
  currentBarrier,
  currentQuestion,
  currentSection,
  initialState,
  transition,
} from './lesson-flow';
import { classifyBarrier } from './classify-barrier';

/** Classifier used by the flow: the rule-based one by default (step 15 may add LLM help on pasted text). */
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
  private readonly stateSignal = signal<FlowState | null>(null);

  /** Null until a lesson is started. */
  readonly state = this.stateSignal.asReadonly();

  readonly phase = computed(() => this.stateSignal()?.phase ?? null);
  readonly lesson = computed(() => this.stateSignal()?.lesson ?? null);
  readonly section = computed(() => this.select(currentSection));
  readonly question = computed(() => this.select(currentQuestion));
  readonly adaptation = computed(() => this.select(currentAdaptation));
  readonly barrier = computed(() => this.select(currentBarrier));
  readonly entries = computed(() => this.stateSignal()?.entries ?? []);
  readonly progress = computed(() => {
    const state = this.stateSignal();
    return state ? { current: state.sectionIndex + 1, total: state.lesson.sections.length } : null;
  });

  start(lesson: Lesson): void {
    this.stateSignal.set(initialState(lesson));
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

  toggleWord(term: string): void {
    this.dispatch({ type: 'TOGGLE_WORD', term });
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

  private dispatch(event: FlowEvent): void {
    const state = this.stateSignal();
    if (!state) return;
    const next = transition(state, event, this.classify);
    this.stateSignal.set(next);
    // Each finished section updates the barrier map saved on this device.
    if (next.entries !== state.entries) {
      this.mapStore.save({ lessonId: next.lesson.id, lessonTitle: next.lesson.title, entries: [...next.entries] });
    }
  }

  private select<T>(selector: (state: FlowState) => T): T | null {
    const state = this.stateSignal();
    return state ? selector(state) : null;
  }
}
