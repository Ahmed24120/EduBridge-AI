import { BarrierSignals } from '../shared/models';
import { classifyBarrier, scoreBarriers } from './classify-barrier';

const none: BarrierSignals = { wrongOptionBarrier: null, lookups: [], reportedReason: null, tried: [] };
const meaning = (term: string) => ({ term, kind: 'meaning' as const });
const translation = (term: string) => ({ term, kind: 'translation' as const });
const signals = (s: Partial<BarrierSignals>): BarrierSignals => ({ ...none, ...s });

describe('classifyBarrier (rule-based)', () => {
  describe('one case per barrier type', () => {
    it('VOCABULARY: the student asked what hard words mean', () => {
      expect(classifyBarrier(signals({ lookups: [meaning('vapour'), meaning('atmosphere')] }))).toBe('VOCABULARY');
    });

    it('LANGUAGE: the student asked for translations of words', () => {
      expect(classifyBarrier(signals({ lookups: [translation('vapour'), translation('rises')] }))).toBe('LANGUAGE');
    });

    it('LANGUAGE: a sentence explained counts like a translation', () => {
      expect(classifyBarrier(signals({ lookups: [{ term: 'The water rises.', kind: 'sentence' }] }))).toBe('LANGUAGE');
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

  it('signals add up: a VOCABULARY wrong option + 2 meanings asked (4) beat a DENSITY reason (3)', () => {
    // VOCABULARY = 2 (option) + 2 (two meanings) = 4 > DENSITY = 3 (reason)
    expect(
      classifyBarrier(
        signals({ reportedReason: 'DENSITY', wrongOptionBarrier: 'VOCABULARY', lookups: [meaning('a'), meaning('b')] }),
      ),
    ).toBe('VOCABULARY');
  });

  it('on a tie the stronger source wins (wrong option over looked-up words)', () => {
    // DENSITY = 2 (option), VOCABULARY = 2 (two meanings)
    expect(classifyBarrier(signals({ wrongOptionBarrier: 'DENSITY', lookups: [meaning('a'), meaning('b')] }))).toBe('DENSITY');
  });

  it('more translations than meanings: LANGUAGE wins over VOCABULARY', () => {
    expect(
      classifyBarrier(signals({ lookups: [translation('a'), translation('b'), meaning('c')] })),
    ).toBe('LANGUAGE');
  });

  it('never returns a barrier already tried on this section', () => {
    expect(classifyBarrier(signals({ wrongOptionBarrier: 'VOCABULARY', tried: ['VOCABULARY'] }))).toBeNull();
    expect(
      classifyBarrier(signals({ reportedReason: 'LANGUAGE', wrongOptionBarrier: 'DENSITY', tried: ['LANGUAGE'] })),
    ).toBe('DENSITY');
  });

  it('exposes the scores so the rule can be explained', () => {
    expect(
      scoreBarriers(signals({ reportedReason: 'LANGUAGE', wrongOptionBarrier: 'LANGUAGE', lookups: [meaning('x'), translation('y')] })),
    ).toEqual({
      VOCABULARY: 1,
      LANGUAGE: 6,
      MISSING_PREREQUISITE: 0,
      DENSITY: 0,
    });
  });
});
