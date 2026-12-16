import * as z from 'zod';
import { Lesson, MAX_SOURCE_CHARS } from '../shared/models';

export interface DocumentLesson {
  title: string;
  text: string;
  pages: { number: number; text: string }[];
}

const marker = /^\[\[page (\d{1,5})\]\]$/i;
const heading =
  /^(?:#\s+|(?=(?:lesson|chapter|leçon|chapitre|الدرس|الفصل)\s+[\d٠-٩]+(?:[. :–-]|$)))/iu;

/** Only explicit lesson boundaries split the source. Smaller headings belong to their lesson. */
export function documentLessons(source: string): DocumentLesson[] {
  const lessons: DocumentLesson[] = [];
  let page = 0;
  let current: DocumentLesson = { title: '', text: '', pages: [] };
  for (const line of source.split(/\r?\n/)) {
    const clean = line.trim();
    const match = marker.exec(clean);
    if (match) {
      page = Number(match[1]);
      continue;
    }
    if (heading.test(clean)) {
      if (current.title && current.text.trim()) {
        lessons.push(current);
        current = { title: '', text: '', pages: [] };
      }
      current.title = clean.replace(/^#\s+/, '');
    }
    current.text += line + '\n';
    if (page) {
      if (current.pages.at(-1)?.number !== page) current.pages.push({ number: page, text: '' });
      current.pages.at(-1)!.text += line + '\n';
    }
  }
  if (current.text.trim()) lessons.push(current);
  return lessons.map((item) => ({ ...item, text: item.text.trim() }));
}

const compact = (s: string) => s.replace(/\s+/g, ' ').trim();

export function attachSource(
  lesson: Lesson,
  source: DocumentLesson,
  documentId: string,
  index: number,
): Lesson {
  const pages = source.pages.map((p) => ({ ...p, text: compact(p.text) }));
  return {
    ...lesson,
    documentId,
    documentLesson: index,
    sections: lesson.sections.map((section) => ({
      ...section,
      pages: section.paragraphs.map((p) => {
        const matches = pages.filter((page) => page.text.includes(compact(p)));
        return matches.length === 1 ? matches[0].number : null;
      }),
    })),
  };
}

export const documentSchema = z.object({
  id: z.string().min(1).max(64),
  source: z.string().max(MAX_SOURCE_CHARS),
  index: z.number().int().nonnegative(),
  part: z.number().int().nonnegative(),
  count: z.number().int().positive(),
  lessonId: z.string().max(64),
});
export type StudyDocument = z.infer<typeof documentSchema>;
