import { countWords, estimateMinutes } from './reading-time';

describe('reading time', () => {
  it('counts words, in English and in Arabic', () => {
    expect(countWords(['Water moves.', 'It rises  and falls.'])).toBe(6);
    expect(countWords(['يتبخر الماء من البحر.'])).toBe(4);
    expect(countWords([])).toBe(0);
  });

  it('is computed from the length, at least 1 minute', () => {
    expect(estimateMinutes(['Short text.'])).toBe(1);
    expect(estimateMinutes([Array(150).fill('word').join(' ')])).toBe(1);
    expect(estimateMinutes([Array(300).fill('word').join(' ')])).toBe(2);
    expect(estimateMinutes([Array(449).fill('word').join(' ')])).toBe(3);
    expect(estimateMinutes([])).toBe(1);
  });
});
