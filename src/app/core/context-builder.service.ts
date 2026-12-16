import { Injectable, inject } from '@angular/core';
import { getDemoLesson } from '../demo/demo-lessons';
import { LessonFlowService } from '../flow/lesson-flow.service';
import { AiApi, AiError } from './ai-api';
import { historyOf, MistakeNotebook, SavedMistake } from './mistake-notebook';
import { ResumeStore } from './resume-store';
import { documentLessons, documentSchema } from './study-document';
import { otherScript, rank } from './lesson-search';
import { CourseStore } from './course-store';
import {
  ContextualTutorRequest,
  Lesson,
  LessonLanguage,
  MAX_ATTACHMENT_CHARS,
  parseLesson,
  Question,
  tutorRequestSchema,
  TutorResponse,
  tutorResponseSchema,
  validTutorReply,
} from '../shared/models';

export interface TutorFocus {
  lesson: Lesson;
  sectionId: string;
  item?: SavedMistake;
}

type Mode = ContextualTutorRequest['responseMode'];
type History = ContextualTutorRequest['recentConversationHistory'];
type Excerpt = ContextualTutorRequest['relevantOriginalExcerpts'][number];
const unavailable = () =>
  new AiError(
    'refused',
    'I cannot locate that passage. Open the original lesson or choose another section.',
  );
const overflow = () =>
  new AiError(
    'refused',
    'This context is too long. Start a new conversation or select a shorter section.',
  );

/** At most this many characters of course text per question (PLAN-V3 §4.5): the request stays small. */
export const CONTEXT_BUDGET = 12_000;
const EXCERPT_MAX = 2_000;

interface Passage {
  sectionId: string;
  paragraph: number;
  text: string;
  page?: number;
}

const excerptOf = (p: Passage): Excerpt => ({
  sectionId: p.sectionId,
  paragraph: p.paragraph,
  text: p.text.length > EXCERPT_MAX ? p.text.slice(0, EXCERPT_MAX) : p.text,
  page: p.page,
});

/** A photo or PDF attached to one question (its text). */
export interface Attachment {
  name: string;
  text: string;
}

/** Another document of the same course (lesson, exam, exercises, notes): searched like the lesson. */
export interface CourseText {
  name: string;
  text: string;
}

function retrieve(focus: TutorFocus, message: string, course: readonly CourseText[] = []): Excerpt[] {
  const { lesson, sectionId } = focus;
  const current = lesson.sections.find((s) => s.id === sectionId);
  if (!current) throw unavailable();
  const index = lesson.sections.indexOf(current);
  const neighbour = (direction: -1 | 1): Passage | null => {
    const adjacent = lesson.sections[index + direction];
    if (!adjacent?.paragraphs.length) return null;
    const paragraph = direction < 0 ? adjacent.paragraphs.length - 1 : 0;
    return { sectionId: adjacent.id, paragraph, text: adjacent.paragraphs[paragraph], page: adjacent.pages?.[paragraph] ?? undefined };
  };
  const results: Excerpt[] = [];
  const add = (p: Passage | null) => {
    if (p && results.length < 3 && !results.some((e) => e.text === p.text) && !current.paragraphs.includes(p.text))
      results.push(excerptOf(p));
  };

  // An explicit request for a neighbouring section can lack search terms.
  const direction = /previous|précédent|السابق/iu.test(message)
    ? -1
    : /next section|suivant|التالي/iu.test(message)
      ? 1
      : 0;
  if (direction) {
    const adjacent = neighbour(direction);
    if (!adjacent) throw unavailable();
    add(adjacent);
  }

  // A question in another script than the lesson: word search cannot match. Send the two
  // neighbouring sections and let the model bridge the languages.
  if (otherScript(message, current.paragraphs.join(' '))) {
    add(neighbour(-1));
    add(neighbour(1));
    return results;
  }

  const candidates: Passage[] = [];
  for (const section of lesson.sections) {
    if (section.id !== sectionId)
      section.paragraphs.forEach((text, i) =>
        candidates.push({ sectionId: section.id, paragraph: i, text, page: section.pages?.[i] ?? undefined }),
      );
  }
  // Only the chosen lesson of a long document is eligible, even if another lesson uses the same terms.
  if (lesson.documentId && lesson.documentLesson !== undefined) {
    try {
      const doc = documentSchema.safeParse(
        JSON.parse(localStorage.getItem('edubridge.source.' + lesson.documentId) ?? 'null'),
      ).data;
      if (doc?.id === lesson.documentId) {
        const original = documentLessons(doc.source)[lesson.documentLesson];
        original?.text.split(/\n\s*\n/).forEach((p, i) => {
          const pages = original.pages.filter((page) => page.text.includes(p));
          candidates.push({ sectionId: 'source', paragraph: i, text: p, page: pages.length === 1 ? pages[0].number : undefined });
        });
      }
    } catch {
      /* The full active section remains available. */
    }
  }
  // v3: the other documents of the course (exam, exercises, notes…) are searched too.
  course.forEach((doc) =>
    doc.text
      .split(/\n\s*\n/)
      .map((p) => p.trim())
      .filter(Boolean)
      .forEach((p, i) => candidates.push({ sectionId: ('doc ' + doc.name).slice(0, 64), paragraph: i, text: p })),
  );
  const expand =
    /compare|contrast|other section|autre|قارن/iu.test(message);
  const whole: Passage = { sectionId, paragraph: 0, text: current.paragraphs.join(' ') };
  const [mine, ...others] = rank(message, [whole, ...candidates], (p) => p.text);
  others
    .filter((r) => !current.paragraphs.includes(r.item.text) && r.score >= 0.5 && (expand || r.score > mine.score))
    .sort((a, b) => b.score - a.score)
    .forEach((r) => add(r.item));
  return results;
}

/** Drops the least useful excerpts until section + excerpts + plan fit in the budget. */
function withinBudget(section: string, excerpts: Excerpt[], plan: string[]): Excerpt[] {
  const kept = [...excerpts];
  const size = () => section.length + plan.join('').length + kept.reduce((n, e) => n + e.text.length, 0);
  while (kept.length && size() > CONTEXT_BUDGET) kept.pop();
  return kept;
}

export function buildContext(
  focus: TutorFocus,
  conversationId: string,
  studentMessage: string,
  responseLanguage: LessonLanguage,
  responseMode: Mode,
  history: History,
  course: readonly CourseText[] = [],
  attachment?: Attachment,
): ContextualTutorRequest {
  const { lesson, sectionId, item } = focus;
  const section = lesson.sections.find((s) => s.id === sectionId);
  if (!section?.paragraphs.length) throw unavailable();
  // The titles of the bites, so the tutor can answer « what is this lesson about? » or point to a bite.
  const plan = lesson.sections.map((s, i) => `${i + 1}. ${s.title}`.slice(0, 200)).slice(0, 40);
  const attempts = item ? historyOf(item) : [];
  const latestVariant = responseMode !== 'test' ? attempts.at(-1)?.variant : undefined;
  const question = latestVariant ?? item?.question;
  const mistake = [...attempts]
    .reverse()
    .find((attempt) => !attempt.right && !attempt.variant && attempt.optionId);
  const selectedId = latestVariant
    ? attempts.at(-1)?.optionId
    : (mistake?.optionId ?? item?.chosenOptionId);
  const selected = question?.options.find((o) => o.id === selectedId);
  const correct = question?.options.find((o) => o.id === question.correctOptionId);
  const recent = attempts.slice(-5).flatMap((attempt) => {
    const q = attempt.variant ?? item?.question;
    const option = q?.options.find((o) => o.id === attempt.optionId);
    return option
      ? [{ answer: option.text, right: attempt.right, question: attempt.variant?.prompt }]
      : [];
  });
  const request = tutorRequestSchema.safeParse({
    conversationId,
    lessonId: lesson.id,
    lessonTitle: lesson.title,
    documentId: lesson.documentId,
    currentSectionId: sectionId,
    currentSectionContent: section.paragraphs.join('\n\n'),
    relevantOriginalExcerpts: withinBudget(section.paragraphs.join('\n\n'), retrieve(focus, studentMessage, course), plan),
    lessonPlan: plan,
    currentQuestion: question?.prompt,
    questionId: question?.id,
    objective: question?.objective,
    answerOptions: question?.options.map((o) => o.text),
    selectedAnswer: selected?.text,
    correctAnswer: correct?.text,
    previousExplanation:
      [selected?.why, question?.explanation].filter(Boolean).join(' ') || undefined,
    learningBarrier: selected?.barrier,
    relevantAttemptHistory: recent,
    recentConversationHistory: history.slice(-4),
    studentMessage,
    responseLanguage,
    responseMode,
    lessonLanguage: lesson.language,
    excludedPrompts:
      responseMode === 'test'
        ? [
            ...(section.quiz ?? [section.check]),
            ...section.recheck,
            ...attempts.flatMap((a) => (a.variant ? [a.variant] : [])).slice(-3),
          ].map((q) => q.prompt)
        : undefined,
    // For this question only; never kept in the conversation sent next time.
    attachment: attachment && {
      name: attachment.name.slice(0, 200),
      text: attachment.text.slice(0, MAX_ATTACHMENT_CHARS),
    },
  });
  if (!request.success) throw overflow();
  return request.data;
}

@Injectable({ providedIn: 'root' })
export class ContextBuilderService {
  private readonly api = inject(AiApi);
  private readonly flow = inject(LessonFlowService);
  private readonly notebook = inject(MistakeNotebook);
  private readonly resume = inject(ResumeStore);
  private readonly courses = inject(CourseStore);

  active(): TutorFocus | null {
    const point = this.flow.state() ?? this.resume.load();
    if (!point) return null;
    const lesson = point.lesson;
    const section = lesson.sections[point.sectionIndex];
    if (!section) return null;
    const state = this.flow.state();
    const wrong = state?.quizAnswers.find((a) => !a.correct);
    const question =
      this.flow.phase() === 'answered'
        ? this.flow.question()
        : (this.flow.lastWrongAnswer()?.question ??
          section.quiz?.find((q) => q.id === wrong?.questionId));
    const item = this.notebook
      .records()
      .find(
        (m) =>
          m.lessonId === lesson.id &&
          m.question.id === question?.id &&
          (!m.sectionId || m.sectionId === section.id) &&
          m.question.prompt === question?.prompt,
      );
    return { lesson, sectionId: section.id, item };
  }

  savedLesson(id: string): Lesson | undefined {
    const demo = getDemoLesson(id);
    if (demo) return demo;
    try {
      const lesson = parseLesson(
        JSON.parse(localStorage.getItem('edubridge.lesson.' + id) ?? 'null'),
      );
      if (lesson.ok && lesson.value.id === id) return lesson.value;
    } catch {
      /* The question still has its original paragraphs. */
    }
    return undefined;
  }

  revision(item: SavedMistake): TutorFocus {
    const lesson = this.savedLesson(item.lessonId);
    const id = item.sectionId ?? item.question.sectionId;
    const section = lesson?.sections.find((s) =>
      id ? s.id === id : s.title === item.sectionTitle,
    );
    if (lesson && section && section.paragraphs.join('\n') === item.paragraphs.join('\n')) {
      return { lesson, sectionId: section.id, item };
    }
    const sectionId = id ?? 'original';
    return {
      sectionId,
      item,
      lesson: {
        id: item.lessonId,
        title: item.lessonTitle,
        language: item.language,
        source: 'pasted',
        sections: [
          {
            id: sectionId,
            title: item.sectionTitle,
            paragraphs: item.paragraphs,
            check: item.question,
            keyTerms: [],
            adaptations: {},
            recheck: [],
          },
        ],
      },
    };
  }

  async send(
    focus: TutorFocus,
    id: string,
    message: string,
    language: LessonLanguage,
    mode: Mode,
    history: History,
    online: boolean,
    attachment?: Attachment,
  ): Promise<TutorResponse> {
    const course = this.courses.siblings(focus.lesson.documentId).map((d) => ({ name: d.name, text: d.text }));
    const input = buildContext(focus, id, message, language, mode, history, course, attachment);
    // An attached file needs the AI: the offline guide cannot read it.
    if (focus.lesson.source === 'demo' && !online && !attachment) return demoGuide(focus, input);
    return this.api.post(
      'tutor',
      input,
      (body) => {
        const reply = tutorResponseSchema.safeParse((body as { reply?: unknown })?.reply);
        return reply.success && validTutorReply(reply.data, input) ? reply.data : null;
      },
      90000,
    );
  }
}

/** Offline demos use curated paragraphs, examples and explanations. No free-form model call. */
function demoGuide(focus: TutorFocus, input: ContextualTutorRequest): TutorResponse {
  const section = focus.lesson.sections.find((s) => s.id === focus.sectionId)!;
  const index = focus.item?.question.sourceParagraph ?? 0;
  const translation = section.adaptations.LANGUAGE?.translations.find(
    (t) => t.lang === input.responseLanguage,
  );
  const example = section.adaptations.MISSING_PREREQUISITE?.example;
  const answer =
    translation?.paragraphs[index] ??
    input.previousExplanation ??
    section.adaptations.VOCABULARY?.paragraphs[index] ??
    section.paragraphs[index];
  let exercise: Question | undefined;
  if (input.responseMode === 'test' && focus.item) {
    const original = focus.item.question;
    const alternatives = (section.quiz ?? []).filter(
      (q) => q.id !== original.id && q.explanation !== original.explanation,
    );
    const target = original.explanation ?? section.paragraphs[index];
    exercise = {
      ...original,
      id: crypto.randomUUID(),
      prompt: 'Which explanation best answers this question? ' + original.prompt,
      correctOptionId: 'reason',
      options: [
        { id: 'reason', text: target },
        ...alternatives.slice(0, 3).map((q) => ({
          id: q.id,
          text: q.explanation!,
          barrier: 'DENSITY' as const,
          why: 'This explains a different idea. ' + target,
        })),
      ],
    };
  }
  return tutorResponseSchema.parse({
    answer,
    keyIdea: translation ? input.previousExplanation : undefined,
    example,
    sourceReference: section.paragraphs[index],
    confidence: 'high',
    basedOnCourse: true,
    exercise,
  });
}
