import { BARRIER_TYPES, BarrierSignals, BarrierType } from '../shared/models';

/**
 * Rule-based barrier classifier (PROJECT.md §3, CLASSIFY).
 *
 * The result is a HYPOTHESIS that the next question checks, never a diagnosis.
 * Each DETECT signal gives points to one barrier type:
 *
 *   | Signal                                        | Points | Barrier            |
 *   |-----------------------------------------------|--------|--------------------|
 *   | Reason chosen after "I didn't get this"       |   3    | that reason        |
 *   | Wrong option chosen (each one names a barrier)|   2    | that option's type |
 *   | 1 word marked as hard                         |   1    | VOCABULARY         |
 *   | 2 or more words marked as hard                |   2    | VOCABULARY         |
 *
 * Barriers already tried on this section are never chosen again. The highest score wins;
 * on a tie, the strongest source wins (reason > wrong option > marked words).
 * With no signal at all it returns null, and the flow falls back to the first untried adaptation.
 */
export const SIGNAL_POINTS = {
  reportedReason: 3,
  wrongOption: 2,
  oneMarkedWord: 1,
  severalMarkedWords: 2,
} as const;

export type BarrierScores = Record<BarrierType, number>;

export function scoreBarriers(signals: BarrierSignals): BarrierScores {
  const scores: BarrierScores = { VOCABULARY: 0, LANGUAGE: 0, MISSING_PREREQUISITE: 0, DENSITY: 0 };
  if (signals.reportedReason) {
    scores[signals.reportedReason] += SIGNAL_POINTS.reportedReason;
  }
  if (signals.wrongOptionBarrier) {
    scores[signals.wrongOptionBarrier] += SIGNAL_POINTS.wrongOption;
  }
  if (signals.markedWords.length === 1) {
    scores.VOCABULARY += SIGNAL_POINTS.oneMarkedWord;
  } else if (signals.markedWords.length >= 2) {
    scores.VOCABULARY += SIGNAL_POINTS.severalMarkedWords;
  }
  return scores;
}

export function classifyBarrier(signals: BarrierSignals): BarrierType | null {
  const scores = scoreBarriers(signals);
  // Tie-break order: the barrier named by the strongest source first, then the usual order.
  const order = [
    signals.reportedReason,
    signals.wrongOptionBarrier,
    signals.markedWords.length > 0 ? 'VOCABULARY' : null,
    ...BARRIER_TYPES,
  ].filter((b): b is BarrierType => b !== null);

  let best: BarrierType | null = null;
  for (const barrier of order) {
    if (signals.tried.includes(barrier) || scores[barrier] === 0) {
      continue;
    }
    if (best === null || scores[barrier] > scores[best]) {
      best = barrier;
    }
  }
  return best;
}
