import { segmentParagraphs } from './segment';

describe('segmentParagraphs', () => {
  it('makes the first occurrence of each key term clickable and keeps the text intact', () => {
    const [p] = segmentParagraphs(['Vapour rises. More vapour comes.'], ['vapour']);
    expect(p).toEqual([{ text: 'Vapour', term: 'vapour' }, { text: ' rises. More vapour comes.' }]);
    expect(p.map((s) => s.text).join('')).toBe('Vapour rises. More vapour comes.');
  });

  it('only matches whole words', () => {
    const [p] = segmentParagraphs(['The cyclesman knows the cycle.'], ['cycle']);
    expect(p.filter((s) => s.term).map((s) => s.text)).toEqual(['cycle']);
  });

  it('prefers the longer term when terms overlap', () => {
    const [p] = segmentParagraphs(['Warm water vapour rises.'], ['water', 'water vapour']);
    expect(p.filter((s) => s.term).map((s) => s.term)).toEqual(['water vapour']);
  });

  it('continues in the next paragraphs and marks each term once per section', () => {
    const result = segmentParagraphs(['Alpha only.', 'Beta and alpha.'], ['alpha', 'beta']);
    expect(result[0].filter((s) => s.term).map((s) => s.term)).toEqual(['alpha']);
    expect(result[1].filter((s) => s.term).map((s) => s.term)).toEqual(['beta']);
  });

  it('works with Arabic text', () => {
    const [p] = segmentParagraphs(['يُسمّى هذا التحول التبخّر.'], ['التبخّر']);
    expect(p.find((s) => s.term)?.text).toBe('التبخّر');
  });

  it('escapes special characters in terms', () => {
    const [p] = segmentParagraphs(['Compute 1/2 + 1/3 now.'], ['1/2 + 1/3']);
    expect(p.find((s) => s.term)?.text).toBe('1/2 + 1/3');
  });
});
