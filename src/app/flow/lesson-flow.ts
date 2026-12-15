import {
  Adaptation,
  BARRIER_TYPES,
  BarrierMapEntry,
  BarrierSignals,
  BarrierType,
  Lesson,
  LookupKind,
  Option,
  Question,
  Section,
  WordLookup,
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
  /** A word or sentence was looked up in a bubble (signal b). */
  | { type: 'WORD_LOOKED_UP'; term: string; kind: LookupKind }
  | { type: 'NOT_UNDERSTOOD'; reason: BarrierType }
  | { type: 'START_CHECK' }
  | { type: 'ANSWER'; optionId: string }
  | { type: 'TRY_AGAIN' }
  | { type: 'NEXT' }
  /** A pasted lesson's adaptation arrived from the AI service (demo lessons already contain theirs). */
  | { type: 'ADAPTATION_LOADED'; sectionId: string; adaptation: Adaptation };

export interface FlowState {
  readonly lesson: Lesson;
  readonly sectionIndex: number;
  readonly phase: FlowPhase;
  /** Signals for the current section. */
  readonly lookups: readonly WordLookup[];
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
  const meanings = signals.lookups.filter((l) => l.kind === 'meaning').length;
  const others = signals.lookups.length - meanings;
  const fromLookups = signals.lookups.length === 0 ? null : meanings >= others ? 'VOCABULARY' : 'LANGUAGE';
  const candidates = [signals.reportedReason, signals.wrongOptionBarrier, fromLookups] as const;
  return candidates.find((b): b is BarrierType => b !== null && !signals.tried.includes(b)) ?? null;
};

export function initialState(lesson: Lesson): FlowState {
  return {
    lesson,
    sectionIndex: 0,
    phase: 'read',
    lookups: [],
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

/** Words looked up in this section (any kind), for the VOCABULARY adaptation of a pasted lesson. */
export function lookedUpWords(state: FlowState): string[] {
  return [...new Set(state.lookups.filter((l) => l.kind !== 'sentence').map((l) => l.term))];
}

/** The barrier currently being adapted for (last one tried). */
export function currentBarrier(state: FlowState): BarrierType | null {
  return state.tried.at(-1) ?? null;
}

export function currentAdaptation(state: FlowState): Adaptation | null {
  const barrier = currentBarrier(state);
  return barrier ? (currentSection(state).adaptations[barrier] ?? null) : null;
}

/**
 * In the ADAPT phase after a wrong answer: the question that was answered and the option chosen,
 * for "Why not this answer" (v2.1). Null when the student said "I didn't get this" instead.
 * The answered question is the check for the first barrier, then the re-check before the last one.
 */
export function lastWrongAnswer(state: FlowState): { question: Question; option: Option } | null {
  if (state.phase !== 'adapt' || state.lastOptionId === null || state.tried.length === 0) return null;
  const section = currentSection(state);
  const question = state.tried.length === 1 ? section.check : section.recheck[state.tried.length - 2];
  const option = question?.options.find((o) => o.id === state.lastOptionId);
  return question && option && option.id !== question.correctOptionId ? { question, option } : null;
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
    case 'WORD_LOOKED_UP': {
      // Looking up is possible while reading, answering and in an adaptation; not on the map.
      if (state.phase === 'map') return state;
      const term = event.term.trim();
      const seen = state.lookups.some((l) => l.kind === event.kind && l.term.toLowerCase() === term.toLowerCase());
      if (!term || seen) return state;
      return { ...state, lookups: [...state.lookups, { term, kind: event.kind }] };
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

    case 'ADAPTATION_LOADED': {
      const index = state.lesson.sections.findIndex((s) => s.id === event.sectionId);
      if (index < 0) return state;
      const sections = state.lesson.sections.map((section, i) =>
        i === index
          ? { ...section, adaptations: { ...section.adaptations, [event.adaptation.type]: event.adaptation } }
          : section,
      );
      return { ...state, lesson: { ...state.lesson, sections } };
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
 * Picks the next barrier to try. It must not have been tried yet, there must still be a re-check
 * question for it, and it must have an adaptation in this section, or the lesson must be a pasted one
 * (its adaptations are made on demand by the AI service). Otherwise the section is "still hard".
 */
function adaptOrGiveUp(state: FlowState, classify: BarrierClassifier): FlowState {
  const section = currentSection(state);
  const hasQuestionLeft = state.tried.length < section.recheck.length;
  const canAdapt = (b: BarrierType) => section.adaptations[b] !== undefined || state.lesson.source === 'pasted';
  const usable = (b: BarrierType | null): b is BarrierType => b !== null && !state.tried.includes(b) && canAdapt(b);

  const suggested = classify({
    wrongOptionBarrier: state.wrongOptionBarrier,
    lookups: state.lookups,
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
