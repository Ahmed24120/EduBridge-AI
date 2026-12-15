/** A piece of text given to <app-word-text>: plain, a key term (underlined), or a definition. */
export interface WordSegment {
  text: string;
  /** When set, every word of this segment explains this whole term (a key term like "water vapour"). */
  term?: string;
  style?: 'key' | 'dfn' | 'note';
}

export interface WordPiece {
  text: string;
  /** Present when the piece is a word the student can choose. */
  word?: {
    index: number;
    /** What is explained when this word is chosen (the word, or its whole key term). */
    lookup: string;
    /** Position of the word in the full text (to find its sentence). */
    offset: number;
  };
}

export interface WordGroup {
  style: 'plain' | 'key' | 'dfn' | 'note';
  pieces: WordPiece[];
}

/** A word: letters, digits and marks (Arabic diacritics), with inner apostrophes or hyphens ("don't", "l'eau", "by-product"). */
const WORD = /[\p{L}\p{N}\p{M}]+(?:['’-][\p{L}\p{N}\p{M}]+)*/gu;

/** Cuts the segments into words and the text between them, numbering the words in reading order. */
export function toWordGroups(segments: readonly WordSegment[]): WordGroup[] {
  let index = 0;
  let offset = 0;
  return segments.map((segment) => {
    const pieces: WordPiece[] = [];
    let cursor = 0;
    for (const match of segment.text.matchAll(WORD)) {
      if (match.index > cursor) pieces.push({ text: segment.text.slice(cursor, match.index) });
      pieces.push({
        text: match[0],
        word: { index: index++, lookup: segment.term ?? match[0], offset: offset + match.index },
      });
      cursor = match.index + match[0].length;
    }
    if (cursor < segment.text.length) pieces.push({ text: segment.text.slice(cursor) });
    offset += segment.text.length;
    return { style: segment.style ?? (segment.term ? 'key' : 'plain'), pieces };
  });
}

const SENTENCE_END = /[.!?…؟]+["'»”)]*(?=\s|$)/gu;

/** The sentence around a position of a text (at most `max` characters, centred on the position). */
export function sentenceAt(text: string, offset: number, max = 400): string {
  let start = 0;
  let end = text.length;
  for (const match of text.matchAll(SENTENCE_END)) {
    const stop = match.index + match[0].length;
    if (stop <= offset) start = stop;
    else {
      end = stop;
      break;
    }
  }
  let sentence = text.slice(start, end).trim();
  if (sentence.length > max) {
    const from = Math.max(0, offset - start - Math.floor(max / 2));
    sentence = sentence.slice(from, from + max).trim();
  }
  return sentence;
}
