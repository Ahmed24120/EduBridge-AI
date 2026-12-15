import {
  Adaptation,
  BARRIER_TYPES,
  BarrierMapEntry,
  BarrierSignals,
  BarrierType,
  Lesson,
  Question,
  Section,
} from '../shared/models';

/**
 * The loop as a pure state machine (PROJECT.md §3):
 *
 *   read ──START_CHECK──▶ check ──ANSWER ok──▶ passed ──NEXT──▶ next section (read) or map
 *     │                     │
 *     │ NOT_UNDERSTOOD      │ ANSWER wrong
 *     ▼                     ▼
 *   adapt ◀───────────── (classify) ◀──── recheck wrong, another strategy left
 *     │ TRY_AGAIN
 *     ▼
 *   recheck ──ANSWER ok──▶ cleared ──NEXT──▶ …
 *     └──ANSWER wrong, nothing left──▶ still-hard ──NEXT──▶ …
 *
 * `transition` never mutates its input and ignores events that make no sense in the current phase.
 */

export type FlowPhase = 'read' | 'check' | 'passed' | 'adapt' | 'recheck' | 'cleared' | 'still-hard' | 'map';

export type FlowEvent =
  | { type: 'TOGGLE_WORD'; term: string }
  | { type: 'NOT_UNDERSTOOD'; reason: BarrierType }
  | { type: 'START_CHECK' }
  | { type: 'ANSWER'; optionId: string }
  | { type: 'TRY_AGAIN' }
  | { type: 'NEXT' };

export interface FlowState {
  readonly lesson: Lesson;
  readonly sectionIndex: number;
  readonly phase: FlowPhase;
  /** Signals for the current section. */
  readonly markedWords: readonly string[];
  readonly reportedReason: BarrierType | null;
  readonly wrongOptionBarrier: BarrierType | null;
  /** Barriers tried on the current section, in order. The last one is the current adaptation. */
  readonly tried: readonly BarrierType[];
  /** Option chosen in the last answer (for feedback), reset on each new question. */
  readonly lastOptionId: string | null;
  /** One entry per finished section (the barrier map). */
  readonly entries: readonly BarrierMapEntry[];
}

/**
 * Chooses the barrier to adapt for. The app uses the rule-based `classifyBarrier`
 * (classify-barrier.ts); `simpleClassifier` is the default of the pure function.
 * May return null or a barrier that cannot be used: the machine then falls back safely.
 */
export type BarrierClassifier = (signals: BarrierSignals) => BarrierType | null;

export const simpleClassifier: BarrierClassifier = (signals) => {
  const candidates = [
    signals.reportedReason,
    signals.wrongOptionBarrier,
    signals.markedWords.length > 0 ? 'VOCABULARY' : null,
  ] as const;
  return candidates.find((b): b is BarrierType => b !== null && !signals.tried.includes(b)) ?? null;
};

export function initialState(lesson: Lesson): FlowState {
  return {
    lesson,
    sectionIndex: 0,
    phase: 'read',
    markedWords: [],
    reportedReason: null,
    wrongOptionBarrier: null,
    tried: [],
    lastOptionId: null,
    entries: [],
  };
}

// ---------- Selectors ----------

export function currentSection(state: FlowState): Section {
  return state.lesson.sections[Math.min(state.sectionIndex, state.lesson.sections.length - 1)];
}

/** The barrier currently being adapted for (last one tried). */
export function currentBarrier(state: FlowState): BarrierType | null {
  return state.tried.at(-1) ?? null;
}

export function currentAdaptation(state: FlowState): Adaptation | null {
  const barrier = currentBarrier(state);
  return barrier ? (currentSection(state).adaptations[barrier] ?? null) : null;
}

/** The question for the current phase: the check question, or the re-check matching the attempt. */
export function currentQuestion(state: FlowState): Question | null {
  const section = currentSection(state);
  if (state.phase === 'check' || state.phase === 'passed') {
    return section.check;
  }
  if (state.phase === 'recheck' || state.phase === 'cleared' || state.phase === 'still-hard') {
    return state.tried.length > 0 ? (section.recheck[state.tried.length - 1] ?? null) : null;
  }
  return null;
}

// ---------- Transition ----------

export function transition(
  state: FlowState,
  event: FlowEvent,
  classify: BarrierClassifier = simpleClassifier,
): FlowState {
  switch (event.type) {
    case 'TOGGLE_WORD': {
      if (state.phase !== 'read') return state;
      const marked = state.markedWords.includes(event.term)
        ? state.markedWords.filter((w) => w !== event.term)
        : [...state.markedWords, event.term];
      return { ...state, markedWords: marked };
    }

    case 'NOT_UNDERSTOOD': {
      if (state.phase !== 'read') return state;
      return adaptOrGiveUp({ ...state, reportedReason: event.reason }, classify);
    }

    case 'START_CHECK': {
      if (state.phase !== 'read') return state;
      return { ...state, phase: 'check', lastOptionId: null };
    }

    case 'ANSWER': {
      if (state.phase !== 'check' && state.phase !== 'recheck') return state;
      const question = currentQuestion(state);
      const option = question?.options.find((o) => o.id === event.optionId);
      if (!question || !option) return state;

      const answered = { ...state, lastOptionId: option.id };
      if (option.id === question.correctOptionId) {
        return finishSection(answered, state.phase === 'check' ? 'passed' : 'cleared');
      }
      return adaptOrGiveUp({ ...answered, wrongOptionBarrier: option.barrier ?? null }, classify);
    }

    case 'TRY_AGAIN': {
      if (state.phase !== 'adapt') return state;
      return { ...state, phase: 'recheck', lastOptionId: null };
    }

    case 'NEXT': {
      if (state.phase !== 'passed' && state.phase !== 'cleared' && state.phase !== 'still-hard') return state;
      const nextIndex = state.sectionIndex + 1;
      if (nextIndex >= state.lesson.sections.length) {
        return { ...state, phase: 'map' };
      }
      return {
        ...initialState(state.lesson),
        sectionIndex: nextIndex,
        entries: state.entries,
      };
    }
  }
}

// ---------- Helpers ----------

/**
 * Picks the next barrier to try. It must have an adaptation in this section, must not have been
 * tried yet, and there must still be a re-check question for it. Otherwise the section is "still hard".
 */
function adaptOrGiveUp(state: FlowState, classify: BarrierClassifier): FlowState {
  const section = currentSection(state);
  const hasQuestionLeft = state.tried.length < section.recheck.length;
  const usable = (b: BarrierType | null): b is BarrierType =>
    b !== null && !state.tried.includes(b) && section.adaptations[b] !== undefined;

  const suggested = classify({
    wrongOptionBarrier: state.wrongOptionBarrier,
    markedWords: state.markedWords,
    reportedReason: state.reportedReason,
    tried: state.tried,
  });
  const barrier = usable(suggested) ? suggested : BARRIER_TYPES.find(usable);

  if (!hasQuestionLeft || barrier === undefined) {
    // Nothing new to try: record the section honestly as still hard.
    return finishSection(state, 'still-hard');
  }
  return { ...state, phase: 'adapt', tried: [...state.tried, barrier] };
}

function finishSection(state: FlowState, phase: 'passed' | 'cleared' | 'still-hard'): FlowState {
  const section = currentSection(state);
  const entry: BarrierMapEntry = {
    sectionId: section.id,
    sectionTitle: section.title,
    barriers: [...state.tried],
    status: phase === 'passed' ? 'no-barrier' : phase === 'cleared' ? 'cleared' : 'still-hard',
  };
  return {
    ...state,
    phase,
    entries: [...state.entries.filter((e) => e.sectionId !== section.id), entry],
  };
}
