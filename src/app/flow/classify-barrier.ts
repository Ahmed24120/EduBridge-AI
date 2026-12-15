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
 *   | Meaning of 1 word asked (word bubble)         |   1    | VOCABULARY         |
 *   | Meaning of 2 or more words asked              |   2    | VOCABULARY         |
 *   | Translation of 1 word, or 1 sentence explained|   1    | LANGUAGE           |
 *   | 2 or more translations / sentences            |   2    | LANGUAGE           |
 *
 * Barriers already tried on this section are never chosen again. The highest score wins;
 * on a tie, the strongest source wins (reason > wrong option > looked-up words).
 * With no signal at all it returns null, and the flow falls back to the first untried adaptation.
 */
export const SIGNAL_POINTS = {
  reportedReason: 3,
  wrongOption: 2,
  oneLookup: 1,
  severalLookups: 2,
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
  const meanings = signals.lookups.filter((l) => l.kind === 'meaning').length;
  const languageLookups = signals.lookups.length - meanings;
  scores.VOCABULARY += lookupPoints(meanings);
  scores.LANGUAGE += lookupPoints(languageLookups);
  return scores;
}

function lookupPoints(count: number): number {
  return count === 0 ? 0 : count === 1 ? SIGNAL_POINTS.oneLookup : SIGNAL_POINTS.severalLookups;
}

export function classifyBarrier(signals: BarrierSignals): BarrierType | null {
  const scores = scoreBarriers(signals);
  // Tie-break order: the barrier named by the strongest source first, then the usual order.
  const order = [
    signals.reportedReason,
    signals.wrongOptionBarrier,
    ...(scores.LANGUAGE > scores.VOCABULARY ? (['LANGUAGE', 'VOCABULARY'] as const) : (['VOCABULARY', 'LANGUAGE'] as const)),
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
