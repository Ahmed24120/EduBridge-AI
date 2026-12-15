/** Words a student reads per minute, used for "about N min". Slow on purpose: many students read in a second language. */
export const WORDS_PER_MINUTE = 150;

/** Number of words in some paragraphs (works for Arabic too: words are separated by spaces). */
export function countWords(paragraphs: readonly string[]): number {
  return paragraphs.join(' ').split(/\s+/).filter(Boolean).length;
}

/**
 * Honest reading time of a bite, in whole minutes, at least 1. It is computed from the text length
 * and always shown as "about N min": it is an estimate, never a promise.
 */
export function estimateMinutes(paragraphs: readonly string[]): number {
  return Math.max(1, Math.round(countWords(paragraphs) / WORDS_PER_MINUTE));
}
