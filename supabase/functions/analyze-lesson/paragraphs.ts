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
