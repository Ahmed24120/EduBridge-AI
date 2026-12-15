import { detectLanguage, dirOf } from './language';
import { LESSON_LANGUAGES, LessonLanguage } from './models';

/**
 * Display helpers for languages, shared by every screen (before v2.1 they were copied in several files).
 * `native` is how the language names itself (for choices); `english` is for English sentences.
 */
export const LANGUAGE_LABELS: Record<LessonLanguage, { native: string; english: string; dir: 'ltr' | 'rtl' }> = {
  en: { native: 'English', english: 'English', dir: 'ltr' },
  fr: { native: 'Français', english: 'French', dir: 'ltr' },
  ar: { native: 'العربية', english: 'Arabic', dir: 'rtl' },
};

export const LANGUAGE_CHOICES = LESSON_LANGUAGES.map((value) => ({
  value,
  label: LANGUAGE_LABELS[value].native,
  dir: LANGUAGE_LABELS[value].dir,
}));

/** The language of a short text we only have as text (a title, a saved question): its letters tell it. */
export function textLang(text: string): LessonLanguage {
  return detectLanguage(text) ?? 'en';
}

/** `lang` and `dir` for a short text. */
export function textLangDir(text: string): { lang: LessonLanguage; dir: 'ltr' | 'rtl' } {
  const lang = textLang(text);
  return { lang, dir: dirOf(lang) };
}
