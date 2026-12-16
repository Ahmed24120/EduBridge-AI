import { isInScriptOf, realLanguage } from '../_shared/language.ts';
import { parseLesson, type Lesson, type LessonLanguage, type ParseResult, type Question } from '../_shared/models.ts';
import type { SplitLesson } from './paragraphs.ts';
import type { DraftQuestion, LessonDraft } from './prompt.ts';

const LANGUAGE_NAMES: Record<LessonLanguage, string> = { en: 'English', fr: 'French', ar: 'Arabic' };

const OPTION_IDS = ['a', 'b', 'c', 'd', 'e'];
const MAX_KEY_TERMS = 6;
const RECHECKS_KEPT = 2;

/** Rotates the options so the correct answer is not always in the same place (deterministic). */
function rotate<T>(items: readonly T[], by: number): T[] {
  if (items.length === 0) return [];
  const shift = by % items.length;
  return [...items.slice(shift), ...items.slice(0, shift)];
}

/** A hint or a "why" must be in the language of the text; otherwise it is dropped (the lesson stays valid). */
function inTextScript(value: string | undefined | null, language: LessonLanguage | undefined): string {
  const text = value?.trim() ?? '';
  if (!text) return '';
  return language && !isInScriptOf(text, language) ? '' : text.slice(0, 300);
}

export function toQuestion(draft: DraftQuestion, id: string, shift: number, language: LessonLanguage, sectionId: string, start: number): Question {
  const options = rotate(draft.options, shift).map((o, i) => {
    const why = o.barrier ? inTextScript(o.why, language) : '';
    return {
      id: OPTION_IDS[i] ?? `o${i}`,
      text: o.text.trim(),
      ...(o.barrier ? { barrier: o.barrier } : {}),
      // Optional (v2.1): kept only for a wrong option, and only when the model wrote one.
      ...(why ? { why } : {}),
    };
  });
  const correct = options.filter((o) => !o.barrier);
  // Exactly one correct option is required; otherwise the schema check below rejects the lesson.
  const correctOptionId = correct.length === 1 ? correct[0].id : '';
  const hint = inTextScript(draft.hint, language);
  return {
    id, prompt: draft.prompt.trim(), options, correctOptionId, ...(hint ? { hint } : {}),
    ...(draft.sourceParagraph !== undefined ? {
      sectionId, sourceParagraph: draft.sourceParagraph - start,
      skill: draft.skill, objective: draft.objective, difficulty: draft.difficulty, explanation: draft.explanation,
    } : {}),
  };
}

/** Keeps only key terms that really appear in the section (first spelling wins, no duplicates). */
function keepKeyTerms(terms: readonly string[], sectionText: string): string[] {
  const text = sectionText.toLowerCase();
  const seen = new Set<string>();
  const kept: string[] = [];
  for (const raw of terms) {
    const term = raw.trim();
    const key = term.toLowerCase();
    if (term && !seen.has(key) && text.includes(key)) {
      seen.add(key);
      kept.push(term);
    }
  }
  return kept.slice(0, MAX_KEY_TERMS);
}

/**
 * Turns the model's draft into a Lesson and validates it with the shared schema.
 * Sections are cut from OUR paragraphs at the start numbers chosen by the model:
 * no gap, no overlap, and the student's text is kept word for word.
 */
export function draftToLesson(
  draft: LessonDraft,
  split: SplitLesson,
  hint: LessonLanguage,
  lessonId: string,
): ParseResult<Lesson> {
  const { paragraphs, headings } = split;
  // The language of the lesson is the REAL language of the text (its script first), never a button.
  const reported = draft.sourceLanguage === 'other' ? null : draft.sourceLanguage;
  const language = realLanguage(paragraphs.join(' '), reported ?? hint);

  // One section per valid start number, in order; the first section always starts at 0.
  const byStart = new Map<number, LessonDraft['sections'][number]>();
  for (const section of draft.sections) {
    const start = section.startParagraph;
    if (Number.isInteger(start) && start >= 0 && start < paragraphs.length && !byStart.has(start)) {
      byStart.set(start, section);
    }
  }
  const starts = [...byStart.keys()].sort((a, b) => a - b);
  if (starts.length === 0) {
    return { ok: false, error: 'No section has a valid startParagraph.' };
  }
  if (starts[0] !== 0) {
    byStart.set(0, byStart.get(starts[0])!);
    byStart.delete(starts[0]);
    starts[0] = 0;
  }

  const sections = starts.map((start, index) => {
    const original = byStart.get(start)!;
    // A validated second exercise can fill a sparse bank. Always keep a separate recheck.
    const draftSection = original.check.sourceParagraph !== undefined && !original.more?.length && original.recheck.length === 2
      ? { ...original, more: original.recheck.slice(0, 1), recheck: original.recheck.slice(1) }
      : original;
    const end = starts[index + 1] ?? paragraphs.length;
    const sectionParagraphs = paragraphs.slice(start, end);
    const sectionId = `s${index + 1}`;
    return {
      id: sectionId,
      title: headings[start] ?? draftSection.title.trim(),
      paragraphs: sectionParagraphs,
      keyTerms: keepKeyTerms(draftSection.keyTerms, sectionParagraphs.join(' ')),
      check: toQuestion(draftSection.check, `${sectionId}-check`, index, language, sectionId, start),
      // v2.2: the quiz is the check question + up to 6 more (only when the model wrote some).
      ...((draftSection.more?.length ?? 0) > 0
        ? {
            quiz: [
              toQuestion(draftSection.check, `${sectionId}-check`, index, language, sectionId, start),
              ...draftSection.more!
                .slice(0, 6)
                .map((q, i) => toQuestion(q, `${sectionId}-quiz-${i + 2}`, index + i + 2, language, sectionId, start)),
            ],
          }
        : {}),
      recheck: draftSection.recheck
        .slice(0, RECHECKS_KEPT)
        .map((q, i) => toQuestion(q, `${sectionId}-recheck-${i + 1}`, index + i + 1, language, sectionId, start)),
      // Adaptations of pasted lessons come from the adapt-section function (step 15).
      adaptations: {},
    };
  });

  // Questions and titles must be in the language of the text (Arabic letters for ar, Latin for en/fr).
  const written = sections.flatMap((s) => [s.title, ...(s.quiz ?? [s.check]), ...s.recheck]).map((q) =>
    typeof q === 'string'
      ? q
      : [q.prompt, q.hint ?? '', ...q.options.flatMap((o) => [o.text, o.why ?? ''])].join(' '),
  );
  if (!isInScriptOf([draft.title, ...written].join(' '), language)) {
    return {
      ok: false,
      error: `The lesson text is in ${LANGUAGE_NAMES[language]}: write the title, section titles, questions and options in ${LANGUAGE_NAMES[language]}.`,
    };
  }

  return parseLesson({ id: lessonId, title: split.title ?? draft.title.trim(), language, source: 'pasted', sections });
}
