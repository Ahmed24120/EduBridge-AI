import { stableShuffle } from './shuffle';

describe('stableShuffle', () => {
  it('keeps every item, the same order for the same key, and moves the first item for many keys', () => {
    const items = ['a', 'b', 'c', 'd'];
    const once = stableShuffle(items, 'q-1');
    expect([...once].sort()).toEqual(items);
    expect(stableShuffle(items, 'q-1')).toEqual(once);
    const firsts = new Set(Array.from({ length: 40 }, (_, i) => stableShuffle(items, `question-${i}`)[0]));
    expect(firsts.size).toBeGreaterThan(2);
    expect(items).toEqual(['a', 'b', 'c', 'd']); // not changed in place
  });
});
