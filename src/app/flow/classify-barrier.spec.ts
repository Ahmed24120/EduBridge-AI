import { BarrierSignals } from '../shared/models';
import { classifyBarrier, scoreBarriers } from './classify-barrier';

const none: BarrierSignals = { wrongOptionBarrier: null, markedWords: [], reportedReason: null, tried: [] };
const signals = (s: Partial<BarrierSignals>): BarrierSignals => ({ ...none, ...s });

describe('classifyBarrier (rule-based)', () => {
  describe('one case per barrier type', () => {
    it('VOCABULARY: the student marked hard words', () => {
      expect(classifyBarrier(signals({ markedWords: ['vapour', 'atmosphere'] }))).toBe('VOCABULARY');
    });

    it('LANGUAGE: the student said the language was the problem', () => {
      expect(classifyBarrier(signals({ reportedReason: 'LANGUAGE' }))).toBe('LANGUAGE');
    });

    it('MISSING_PREREQUISITE: the wrong answer shows a missing earlier idea', () => {
      expect(classifyBarrier(signals({ wrongOptionBarrier: 'MISSING_PREREQUISITE' }))).toBe('MISSING_PREREQUISITE');
    });

    it('DENSITY: "too much at once" plus a wrong answer that mixed up the steps', () => {
      expect(classifyBarrier(signals({ reportedReason: 'DENSITY', wrongOptionBarrier: 'DENSITY' }))).toBe('DENSITY');
    });
  });

  it('returns null when there is no signal', () => {
    expect(classifyBarrier(none)).toBeNull();
  });

  it("the student's own reason (3) beats a wrong option (2)", () => {
    expect(classifyBarrier(signals({ reportedReason: 'LANGUAGE', wrongOptionBarrier: 'DENSITY' }))).toBe('LANGUAGE');
  });

  it('signals add up: a VOCABULARY wrong option + 2 marked words (4) beat a DENSITY reason (3)', () => {
    // VOCABULARY = 2 (option) + 2 (two words) = 4 > DENSITY = 3 (reason)
    expect(
      classifyBarrier(signals({ reportedReason: 'DENSITY', wrongOptionBarrier: 'VOCABULARY', markedWords: ['a', 'b'] })),
    ).toBe('VOCABULARY');
  });

  it('on a tie the stronger source wins (wrong option over marked words)', () => {
    // DENSITY = 2 (option), VOCABULARY = 2 (two words)
    expect(classifyBarrier(signals({ wrongOptionBarrier: 'DENSITY', markedWords: ['a', 'b'] }))).toBe('DENSITY');
  });

  it('never returns a barrier already tried on this section', () => {
    expect(classifyBarrier(signals({ wrongOptionBarrier: 'VOCABULARY', tried: ['VOCABULARY'] }))).toBeNull();
    expect(
      classifyBarrier(signals({ reportedReason: 'LANGUAGE', wrongOptionBarrier: 'DENSITY', tried: ['LANGUAGE'] })),
    ).toBe('DENSITY');
  });

  it('exposes the scores so the rule can be explained', () => {
    expect(scoreBarriers(signals({ reportedReason: 'LANGUAGE', wrongOptionBarrier: 'LANGUAGE', markedWords: ['x'] }))).toEqual({
      VOCABULARY: 1,
      LANGUAGE: 5,
      MISSING_PREREQUISITE: 0,
      DENSITY: 0,
    });
  });
});
