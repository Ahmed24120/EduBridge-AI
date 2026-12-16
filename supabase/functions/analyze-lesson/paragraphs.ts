/**
 * SPLIT, step 1 (no AI): cut the pasted text into short numbered paragraphs.
 * The model only says where each section starts, so the student's text is
 * never rewritten. Markdown marks (#, **, lists, links) are removed first, so
 * they are never shown to the student; a "#" heading becomes a section title.
 */

/** A paragraph longer than this is cut at sentence ends. */
const MAX_PARAGRAPH_CHARS = 700;
/** Target size of the pieces of a long paragraph. */
const TARGET_PARAGRAPH_CHARS = 450;

/** Sentence end: . ! ? … and the Arabic question mark ؟, followed by spaces. */
const SENTENCE_END = /(?<=[.!?…؟])\s+/u;
const ENDS_LIKE_SENTENCE = /[.!?;:…؟،]["'»”)]*$/u;

const HEADING = /^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/;
const RULE = /^\s{0,3}([-*_])(\s*\1){2,}\s*$/;
const SETEXT = /^\s{0,3}(=+|-{2,})\s*$/;
const LIST_ITEM = /^\s*(?:[-*+•]|\d{1,3}[.)])\s+(.*)$/;
const QUOTE = /^\s{0,3}>\s?/;
const TABLE_SEPARATOR = /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/;

export interface SplitLesson {
  paragraphs: string[];
  /** headings[i]: the heading written just before paragraph i, or null. */
  headings: (string | null)[];
  /** The first level-1 heading written before any paragraph: the lesson title. */
  title: string | null;
}

/** Removes inline Markdown and HTML marks, keeping the words. */
export function cleanInline(text: string): string {
  return text
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '') // images
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1') // links → their text
    .replace(/`([^`]+)`/g, '$1')
    .replace(/(\*\*|__)(.+?)\1/g, '$2') // bold
    .replace(/(^|[\s(«"'])[*_]([^\s*_](?:[^*_]*[^\s*_])?)[*_](?=[\s).,;:!?»"'…؟،]|$)/gu, '$1$2') // italic
    .replace(/\*\*|~~/g, '')
    .replace(/<\/?[a-z][^>]*>/gi, ' ')
    .replace(/\\([\\`*_#[\]()>+\-.!|])/g, '$1');
}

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

export function splitLesson(text: string): SplitLesson {
  const paragraphs: string[] = [];
  const headings: (string | null)[] = [];
  let title: string | null = null;
  let pendingHeading: string | null = null;
  let block: string[] = [];

  const addHeading = (raw: string, level: number) => {
    const heading = clean(cleanInline(raw));
    if (!heading) return;
    if (level === 1 && title === null && paragraphs.length === 0 && pendingHeading === null) {
      title = heading;
    } else {
      pendingHeading = heading;
    }
  };

  const flush = () => {
    const paragraph = clean(cleanInline(block.join('\n')));
    block = [];
    if (!paragraph) return;
    splitLong(paragraph).forEach((piece, i) => {
      paragraphs.push(piece);
      headings.push(i === 0 ? pendingHeading : null);
    });
    pendingHeading = null;
  };

  for (const rawLine of text.replace(/\r\n?/g, '\n').split('\n')) {
    const line = rawLine.replace(QUOTE, '');
    if (!line.trim()) {
      flush();
      continue;
    }
    const heading = HEADING.exec(line);
    if (heading) {
      flush();
      addHeading(heading[2], heading[1].length);
      continue;
    }
    // "Title" followed by "====" or "----": the line above is a heading.
    if (SETEXT.test(line) && block.length === 1) {
      const above = block[0];
      block = [];
      addHeading(above, line.trim().startsWith('=') ? 1 : 2);
      continue;
    }
    if (RULE.test(line) || TABLE_SEPARATOR.test(line)) {
      flush();
      continue;
    }
    const item = LIST_ITEM.exec(line);
    if (item) {
      // Each list item reads as its own sentence.
      const itemText = item[1].trim();
      block.push(ENDS_LIKE_SENTENCE.test(itemText) ? itemText : `${itemText}.`);
      continue;
    }
    if (/^\s*\|.*\|\s*$/.test(line)) {
      const cells = line.trim().slice(1, -1).split('|').map((c) => c.trim()).filter(Boolean);
      block.push(cells.join(', ') + '.');
      continue;
    }
    block.push(line);
  }
  flush();
  return { paragraphs, headings, title };
}

export function splitParagraphs(text: string): string[] {
  return splitLesson(text).paragraphs;
}

/** Cuts one paragraph that is longer than `max` between sentences (or between words, for a giant sentence). */
function cutParagraph(paragraph: string, max: number): string[] {
  if (paragraph.length <= max) return [paragraph];
  const pieces: string[] = [];
  let current = '';
  const push = () => {
    if (current) pieces.push(current);
    current = '';
  };
  for (const sentence of paragraph.split(/(?<=[.!?؟…])\s+/)) {
    if (sentence.length > max) {
      push();
      for (const word of sentence.split(/\s+/)) {
        if (current && current.length + 1 + word.length > max) push();
        if (word.length > max) {
          push();
          for (let i = 0; i < word.length; i += max) pieces.push(word.slice(i, i + max));
        } else {
          current = current ? `${current} ${word}` : word;
        }
      }
      push();
      continue;
    }
    if (current && current.length + 1 + sentence.length > max) push();
    current = current ? `${current} ${sentence}` : sentence;
  }
  push();
  return pieces;
}

/**
 * Long texts (PROJECT.md §4 point 11): the lesson is split into parts of at most `maxChars`
 * characters, and each part becomes one lesson (one AI call each, only when the student gets there).
 * A part ends at a paragraph; a heading starts a new part once the current one is half full,
 * so the parts follow the chapters of the text.
 */
export function splitIntoParts(split: SplitLesson, maxChars: number): SplitLesson[] {
  const paragraphs: string[] = [];
  const headings: (string | null)[] = [];
  split.paragraphs.forEach((paragraph, i) => {
    cutParagraph(paragraph, maxChars).forEach((piece, j) => {
      paragraphs.push(piece);
      headings.push(j === 0 ? split.headings[i] : null);
    });
  });

  const parts: SplitLesson[] = [];
  let current: SplitLesson = { paragraphs: [], headings: [], title: split.title };
  let size = 0;
  paragraphs.forEach((paragraph, i) => {
    const length = paragraph.length + 2;
    const full = size + length > maxChars;
    const newChapter = headings[i] !== null && size > maxChars / 2;
    if (current.paragraphs.length > 0 && (full || newChapter)) {
      parts.push(current);
      current = { paragraphs: [], headings: [], title: split.title };
      size = 0;
    }
    current.paragraphs.push(paragraph);
    current.headings.push(headings[i]);
    size += length;
  });
  if (current.paragraphs.length > 0) parts.push(current);
  return parts;
}
