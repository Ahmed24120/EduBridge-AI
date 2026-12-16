import { normalize, otherScript, rank, terms } from './lesson-search';

const best = (question: string, passages: string[]) => {
  const ranked = rank(question, passages, (p) => p).sort((a, b) => b.score - a.score);
  return ranked[0].score > 0 ? ranked[0].item : null;
};

describe('lesson search (on the device, no AI)', () => {
  it('normalises Arabic letters, diacritics and tatweel', () => {
    expect(normalize('أَكْبَر إلى آخر مـــاء مدرسة')).toBe('اكبر الي اخر ماء مدرسه');
  });

  it('removes French accents and light Arabic prefixes', () => {
    expect(terms('Évaporation rapide')).toEqual(['evaporation', 'rapide']);
    expect(terms('بالماء والشمس')).toEqual(['ماء', 'شمس']);
  });

  it('finds an Arabic passage whatever the prefixes and spelling of the question', () => {
    const passages = [
      'تسخن الشمس مياه المحيطات فيتبخر جزء منها.',
      'يتكاثف بخار الماء في الهواء البارد فتتكون الغيوم.',
      'تسقط الأمطار على الأرض وتجري في الأنهار.',
    ];
    expect(best('ما هي الغيوم؟', passages)).toBe(passages[1]);
    expect(best('وبالأمطار؟', passages)).toBe(passages[2]);
  });

  it('finds a French passage when the question has no accents', () => {
    const passages = [
      "L'évaporation transforme l'eau liquide en vapeur.",
      'La condensation forme les nuages dans un air plus froid.',
    ];
    expect(best('c est quoi la condensation des nuages', passages)).toBe(passages[1]);
    expect(best('evaporation', passages)).toBe(passages[0]);
  });

  it('finds nothing for unrelated words, and spots a question in another script', () => {
    expect(best('football match', ['La condensation forme les nuages.'])).toBeNull();
    expect(otherScript("Qu'est-ce que l'évaporation ?", 'تسخن الشمس مياه المحيطات.')).toBe(true);
    expect(otherScript('ما هو التبخر؟', 'تسخن الشمس مياه المحيطات.')).toBe(false);
    expect(otherScript('What is evaporation?', "L'eau s'évapore.")).toBe(false);
  });
});
