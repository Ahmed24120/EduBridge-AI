/**
 * Language of a text, found from the text itself (never from a button).
 * Shared by the front end and the Edge Functions: `npm run functions:sync` copies this file.
 * No imports, so the same file works in Angular and in Deno.
 */

export type TextLanguage = 'en' | 'fr' | 'ar';

const ARABIC_LETTER = /\p{Script=Arabic}/u;
const LATIN_LETTER = /\p{Script=Latin}/u;

/** Very common words: enough to tell French from English in a paragraph. */
const FRENCH_WORDS = new Set([
  'le', 'la', 'les', 'des', 'du', 'un', 'une', 'et', 'est', 'sont', 'dans', 'pour', 'que', 'qui',
  'avec', 'sur', 'au', 'aux', 'ce', 'cette', 'ces', 'il', 'elle', 'ils', 'nous', 'vous', 'pas', 'par', 'en', 'se',
]);
const ENGLISH_WORDS = new Set([
  'the', 'and', 'is', 'are', 'of', 'to', 'in', 'that', 'it', 'for', 'with', 'on', 'this', 'as', 'was', 'be',
  'by', 'from', 'they', 'we', 'you', 'not', 'or', 'an', 'which', 'when', 'can', 'its', 'their', 'these',
]);

/** Share of Arabic and Latin letters among all letters of the text. */
export function scriptShares(text: string): { arabic: number; latin: number; letters: number } {
  let arabic = 0;
  let latin = 0;
  for (const char of text) {
    if (ARABIC_LETTER.test(char)) arabic++;
    else if (LATIN_LETTER.test(char)) latin++;
  }
  const letters = arabic + latin;
  return letters === 0 ? { arabic: 0, latin: 0, letters } : { arabic: arabic / letters, latin: latin / letters, letters };
}

function words(text: string): string[] {
  return text.toLowerCase().match(/[\p{L}']+/gu) ?? [];
}

/**
 * Best guess of the language of a text, or null when there are no letters.
 * Arabic is found from the script; French and English from their most common words.
 */
export function detectLanguage(text: string): TextLanguage | null {
  const shares = scriptShares(text);
  if (shares.letters === 0) return null;
  if (shares.arabic > shares.latin) return 'ar';
  let fr = 0;
  let en = 0;
  for (const word of words(text)) {
    // "l'eau", "d'un": the French elision counts as French.
    if (FRENCH_WORDS.has(word) || /^[ldjnmsc]'/.test(word)) fr++;
    if (ENGLISH_WORDS.has(word)) en++;
  }
  return fr > en ? 'fr' : 'en';
}

/**
 * French or English when the common words leave no doubt (at least 4, and 4 times more than the
 * other language), else null. Used to correct a wrong guess of the AI on a read file.
 */
export function clearWordLanguage(text: string): 'en' | 'fr' | null {
  const shares = scriptShares(text);
  if (shares.letters === 0 || shares.arabic > shares.latin) return null;
  let fr = 0;
  let en = 0;
  for (const word of words(text)) {
    if (FRENCH_WORDS.has(word) || /^[ldjnmsc]'/.test(word)) fr++;
    if (ENGLISH_WORDS.has(word)) en++;
  }
  if (fr >= 4 && fr >= en * 4) return 'fr';
  if (en >= 4 && en >= fr * 4) return 'en';
  return null;
}

/** True when most letters of the text are in the script of this language (Arabic for ar, Latin for en/fr). */
export function isInScriptOf(text: string, language: TextLanguage): boolean {
  const shares = scriptShares(text);
  if (shares.letters === 0) return false;
  return (language === 'ar' ? shares.arabic : shares.latin) >= 0.6;
}

/**
 * The real language of a text. The script always wins (Arabic letters ⇒ ar, Latin letters ⇒ en or fr);
 * between English and French, `hint` (for example the language reported by the AI) is trusted
 * when it agrees with the script, otherwise the common-words guess is used.
 */
export function realLanguage(text: string, hint?: TextLanguage | null): TextLanguage {
  const detected = detectLanguage(text);
  if (detected === null) return hint ?? 'en';
  if (detected === 'ar') return 'ar';
  return hint === 'en' || hint === 'fr' ? hint : detected;
}

/**
 * True when a "translation" is (almost) the original text: same words for the most part.
 * A real translation between our languages shares few words (names and numbers only).
 */
export function looksLikeCopy(original: string, translation: string): boolean {
  const a = new Set(words(original));
  const b = new Set(words(translation));
  if (a.size === 0 || b.size === 0) return false;
  let shared = 0;
  for (const word of b) if (a.has(word)) shared++;
  return shared / Math.min(a.size, b.size) >= 0.6;
}

export function dirOf(language: TextLanguage): 'rtl' | 'ltr' {
  return language === 'ar' ? 'rtl' : 'ltr';
}

const SCRIPT_NAMES: Record<TextLanguage, string> = { en: 'English', fr: 'French', ar: 'Arabic (Arabic letters)' };

/**
 * Checks one translation of a section: right number of paragraphs, written in the
 * target language, and not a copy of the original. Returns the problem, or null.
 */
export function translationProblem(
  original: readonly string[],
  sourceLanguage: TextLanguage,
  translation: { lang: TextLanguage; paragraphs: readonly string[] },
): string | null {
  const { lang, paragraphs } = translation;
  const name = SCRIPT_NAMES[lang];
  if (lang === sourceLanguage) return `The translation must be in another language than the text (${sourceLanguage}).`;
  if (paragraphs.length !== original.length) {
    return `The ${name} translation must have exactly ${original.length} paragraph(s), one per original paragraph.`;
  }
  const text = paragraphs.join(' ');
  if (!isInScriptOf(text, lang) || (lang !== 'ar' && detectLanguage(text) !== lang)) {
    return `The ${lang} translation must be written in ${name}.`;
  }
  if (looksLikeCopy(original.join(' '), text)) {
    return `The ${lang} translation repeats the original text: really translate it into ${name}.`;
  }
  return null;
}

/**
 * Checks a word or passage explanation written for the student: translation and meaning
 * must be in the help language. Returns the problem, or null.
 */
export function explanationProblem(
  explanation: { translation: string | null; meaning: string },
  textLanguage: TextLanguage,
  helpLanguage: TextLanguage,
): string | null {
  const name = SCRIPT_NAMES[helpLanguage];
  const { translation, meaning } = explanation;
  if (helpLanguage !== textLanguage) {
    if (!translation) return `Give the translation into ${name}.`;
    if (scriptShares(translation).letters > 0 && !isInScriptOf(translation, helpLanguage)) {
      return `The translation must be written in ${name}.`;
    }
  }
  if (!isInScriptOf(meaning, helpLanguage)) return `"meaning" must be written in ${name}.`;
  if (helpLanguage !== 'ar' && words(meaning).length >= 8 && detectLanguage(meaning) !== helpLanguage) {
    return `"meaning" must be written in ${name}.`;
  }
  return null;
}
