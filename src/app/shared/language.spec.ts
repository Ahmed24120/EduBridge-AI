import { detectLanguage, looksLikeCopy, realLanguage, translationProblem } from './language';

describe('language of a text (from the text, never from a button)', () => {
  it('finds Arabic from its letters, French and English from common words', () => {
    expect(detectLanguage('تصنع النباتات غذاءها بنفسها في أوراقها.')).toBe('ar');
    expect(detectLanguage("Les plantes fabriquent leur nourriture dans les feuilles grâce à l'énergie du Soleil.")).toBe('fr');
    expect(detectLanguage('Plants make their own food in the leaves with the energy of the Sun.')).toBe('en');
    expect(detectLanguage('123 !')).toBeNull();
  });

  it('the script wins over the hint (English text + "ar" button stays English)', () => {
    expect(realLanguage('Plants make their own food in the leaves.', 'ar')).toBe('en');
    expect(realLanguage('تصنع النباتات غذاءها بنفسها.', 'fr')).toBe('ar');
    expect(realLanguage('Plants make their own food in the leaves.', 'fr')).toBe('fr'); // the AI or student can choose between en and fr
  });

  it('refuses a "translation" that is a copy or in the wrong letters', () => {
    const original = ['Plants make their own food in the leaves.'];
    expect(looksLikeCopy(original[0], original[0])).toBe(true);
    expect(translationProblem(original, 'en', { lang: 'ar', paragraphs: original })).toMatch(/Arabic/);
    expect(translationProblem(original, 'en', { lang: 'fr', paragraphs: original })).toMatch(/French/);
    expect(translationProblem(original, 'en', { lang: 'ar', paragraphs: ['تصنع النباتات غذاءها في الأوراق.'] })).toBeNull();
    expect(translationProblem(original, 'en', { lang: 'fr', paragraphs: ['Les plantes font leur nourriture dans les feuilles.'] })).toBeNull();
    expect(translationProblem(original, 'en', { lang: 'ar', paragraphs: ['a', 'b'] })).toMatch(/exactly 1/);
  });
});
