/**
 * SPLIT, step 1 (no AI): cut the pasted text into short numbered paragraphs.
 * The model only says where each section starts, so the student's text is
 * never rewritten.
 */

/** A paragraph longer than this is cut at sentence ends. */
const MAX_PARAGRAPH_CHARS = 700;
/** Target size of the pieces of a long paragraph. */
const TARGET_PARAGRAPH_CHARS = 450;

/** Sentence end: . ! ? … and the Arabic question mark ؟, followed by spaces. */
const SENTENCE_END = /(?<=[.!?…؟])\s+/u;

function clean(block: string): string {
  return block.replace(/\s+/g, ' ').trim();
}

function splitLong(paragraph: string): string[] {
  if (paragraph.length <= MAX_PARAGRAPH_CHARS) return [paragraph];
  const pieces: string[] = [];
  let current = '';
  for (const sentence of paragraph.split(SENTENCE_END)) {
    if (current && current.length + 1 + sentence.length > TARGET_PARAGRAPH_CHARS) {
      pieces.push(current);
      current = sentence;
    } else {
      current = current ? `${current} ${sentence}` : sentence;
    }
  }
  if (current) pieces.push(current);
  return pieces;
}

export function splitParagraphs(text: string): string[] {
  return text
    .replace(/\r\n?/g, '\n')
    .split(/\n\s*\n/)
    .map(clean)
    .filter((p) => p.length > 0)
    .flatMap(splitLong);
}
