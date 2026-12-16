/**
 * Search in the student's own course, on the device: no embeddings, no AI call (PLAN-V3 §4.5).
 * Text is normalised (French accents; Arabic diacritics, tatweel, letter variants and light
 * prefixes), then each passage gets a BM25-lite score on words plus a smaller score on character
 * trigrams, which still matches spelling variants ("évaporation" / "evaporer", "بالماء" / "الماء").
 */

const ARABIC = /[؀-ۿ]/;
const STOP = new Set([
  'how', 'the', 'what', 'why', 'does', 'that', 'this', 'and', 'for', 'are', 'with', 'from', 'about',
  'les', 'des', 'que', 'est', 'une', 'dans', 'pour', 'qui', 'pas', 'sur', 'avec', 'quoi', 'comment', 'pourquoi',
  'من', 'هذا', 'هذه', 'في', 'على', 'الى', 'عن', 'ما', 'ماذا', 'لماذا', 'كيف', 'هل', 'التي', 'الذي',
]);

/** Lower case, no French accents; Arabic without diacritics or tatweel, with one form per letter. */
export function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '') // Latin accents
    .replace(/[ً-ٰٟۖ-ۭ]/g, '') // Arabic diacritics
    .replace(/ـ/g, '') // tatweel
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/ة/g, 'ه')
    .normalize('NFC');
}

/** Light Arabic prefix removal (ال و ف ب ل ك), only for words longer than 3 letters. */
function stem(word: string): string {
  if (!ARABIC.test(word)) return word.length > 5 && word.endsWith('s') ? word.slice(0, -1) : word;
  let w = word;
  for (let i = 0; i < 2 && w.length > 3; i++) {
    if (w.startsWith('ال') && w.length > 4) w = w.slice(2);
    else if (/^[وفبلك]/.test(w) && w.length > 4) w = w.slice(1);
    else break;
  }
  if (w.startsWith('ال') && w.length > 4) w = w.slice(2);
  return w;
}

export function terms(text: string): string[] {
  return (normalize(text).match(/[\p{L}\d]+/gu) ?? [])
    .filter((w) => w.length > 2 && !STOP.has(w))
    .map(stem);
}

function trigrams(words: readonly string[]): Set<string> {
  const grams = new Set<string>();
  for (const w of words) {
    const padded = ` ${w} `;
    for (let i = 0; i + 3 <= padded.length; i++) grams.add(padded.slice(i, i + 3));
  }
  return grams;
}

/** True when the question and the lesson are written in different scripts (Arabic vs Latin). */
export function otherScript(question: string, lessonText: string): boolean {
  const letters = (t: string) => (t.match(/\p{L}/gu) ?? []).length;
  const arabic = (t: string) => (t.match(/[؀-ۿ]/g) ?? []).length;
  const q = letters(question);
  const l = letters(lessonText);
  if (q < 3 || l < 3) return false;
  return arabic(question) / q > 0.5 !== arabic(lessonText) / l > 0.5;
}

export interface Ranked<T> {
  item: T;
  score: number;
}

/**
 * Scores every passage for the question. Words count fully (BM25-lite: rare words count more,
 * long passages a little less); shared character trigrams add up to 1 point for near-spellings (from 40% shared).
 */
export function rank<T>(question: string, passages: readonly T[], textOf: (p: T) => string): Ranked<T>[] {
  const query = [...new Set(terms(question))];
  if (!query.length) return passages.map((item) => ({ item, score: 0 }));
  const docs = passages.map((p) => terms(textOf(p)));
  const avg = docs.reduce((n, d) => n + d.length, 0) / Math.max(1, docs.length) || 1;
  const df = new Map<string, number>();
  for (const d of docs) for (const t of new Set(d)) df.set(t, (df.get(t) ?? 0) + 1);
  const queryGrams = trigrams(query);
  const k1 = 1.2;
  const b = 0.75;
  return passages.map((item, i) => {
    const d = docs[i];
    let score = 0;
    for (const t of query) {
      const tf = d.filter((w) => w === t).length;
      if (!tf) continue;
      const idf = Math.log(1 + (docs.length - (df.get(t) ?? 0) + 0.5) / ((df.get(t) ?? 0) + 0.5));
      score += (idf * tf * (k1 + 1)) / (tf + k1 * (1 - b + (b * d.length) / avg));
    }
    if (queryGrams.size) {
      const grams = trigrams(d);
      let shared = 0;
      for (const g of queryGrams) if (grams.has(g)) shared++;
      // Only a real near-spelling counts: a few common letter groups shared by chance do not.
      const ratio = shared / queryGrams.size;
      if (ratio >= 0.4) score += ratio;
    }
    return { item, score };
  });
}
