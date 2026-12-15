/** A piece of a paragraph: plain text, or a key term the student can mark as hard. */
export interface Segment {
  text: string;
  /** The key term (as written in `keyTerms`) when this piece is clickable. */
  term?: string;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Splits paragraphs so that the FIRST occurrence of each key term in the section becomes clickable.
 * Only whole words match (letters of any script, so Arabic works too). Longer terms win over
 * shorter ones they contain ("water vapour" before "water"). Only one button per term keeps the
 * number of keyboard stops small.
 */
export function segmentParagraphs(paragraphs: readonly string[], keyTerms: readonly string[]): Segment[][] {
  const remaining = [...new Set(keyTerms)].sort((a, b) => b.length - a.length);

  return paragraphs.map((paragraph) => {
    const matches: { start: number; end: number; term: string }[] = [];
    for (const term of [...remaining]) {
      const pattern = new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(term)}(?![\\p{L}\\p{N}])`, 'giu');
      for (const match of paragraph.matchAll(pattern)) {
        const start = match.index;
        const end = start + match[0].length;
        if (matches.every((m) => end <= m.start || start >= m.end)) {
          matches.push({ start, end, term });
          remaining.splice(remaining.indexOf(term), 1);
          break;
        }
      }
    }
    matches.sort((a, b) => a.start - b.start);

    const segments: Segment[] = [];
    let cursor = 0;
    for (const m of matches) {
      if (m.start > cursor) segments.push({ text: paragraph.slice(cursor, m.start) });
      segments.push({ text: paragraph.slice(m.start, m.end), term: m.term });
      cursor = m.end;
    }
    if (cursor < paragraph.length) segments.push({ text: paragraph.slice(cursor) });
    return segments;
  });
}
