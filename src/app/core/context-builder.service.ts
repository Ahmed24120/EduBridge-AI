import { Injectable, inject } from '@angular/core';
import { getDemoLesson } from '../demo/demo-lessons';
import { LessonFlowService } from '../flow/lesson-flow.service';
import { AiApi, AiError } from './ai-api';
import { historyOf, MistakeNotebook, SavedMistake } from './mistake-notebook';
import { ResumeStore } from './resume-store';
import { documentLessons, documentSchema } from './study-document';
import {
  ContextualTutorRequest,
  Lesson,
  LessonLanguage,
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

function tokens(text: string): Set<string> {
  return new Set(
    (text.toLowerCase().match(/[\p{L}\d]+/gu) ?? []).filter(
      (w) =>
        w.length > 2 &&
        ![
          'how',
          'the',
          'what',
          'why',
          'does',
          'that',
          'this',
          'les',
          'des',
          'que',
          'est',
          'une',
          'dans',
          'pour',
          'من',
          'هذا',
        ].includes(w),
    ),
  );
}

function retrieve(focus: TutorFocus, message: string): Excerpt[] {
  const { lesson, sectionId } = focus;
  const current = lesson.sections.find((s) => s.id === sectionId);
  if (!current) throw unavailable();
  const words = tokens(message);
  const score = (text: string) => [...tokens(text)].filter((w) => words.has(w)).length;
  const currentScore = score(current.paragraphs.join(' '));
  const expand =
    /compare|contrast|other section|previous|next section|autre|précédent|قارن|السابق/iu.test(
      message,
    );
  const ranked: { excerpt: Excerpt; score: number }[] = [];
  const consider = (id: string, paragraph: number, text: string, page?: number | null) => {
    if (current.paragraphs.includes(text)) return;
    const relevance = score(text);
    if (relevance && (expand || relevance > currentScore)) {
      ranked.push({
        score: relevance,
        excerpt: { sectionId: id, paragraph, text, page: page ?? undefined },
      });
    }
  };
  for (const section of lesson.sections) {
    if (section.id !== sectionId)
      section.paragraphs.forEach((text, i) => consider(section.id, i, text, section.pages?.[i]));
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
          consider('source', i, p, pages.length === 1 ? pages[0].number : undefined);
        });
      }
    } catch {
      /* The full active section remains available. */
    }
  }
  // An explicit request for a neighbouring section can lack search terms.
  const direction = /previous|précédent|السابق/iu.test(message)
    ? -1
    : /next section|suivant|التالي/iu.test(message)
      ? 1
      : 0;
  if (direction) {
    const adjacent = lesson.sections[lesson.sections.indexOf(current) + direction];
    if (!adjacent) throw unavailable();
    const paragraph = direction < 0 ? adjacent.paragraphs.length - 1 : 0;
    ranked.unshift({
      score: Infinity,
      excerpt: {
        sectionId: adjacent.id,
        paragraph,
        text: adjacent.paragraphs[paragraph],
        page: adjacent.pages?.[paragraph] ?? undefined,
      },
    });
  }
  const results: Excerpt[] = [];
  for (const candidate of ranked.sort((a, b) => b.score - a.score)) {
    if (!results.some((e) => e.text === candidate.excerpt.text)) results.push(candidate.excerpt);
    if (results.length === 3) break;
  }
  return results;
}

export function buildContext(
  focus: TutorFocus,
  conversationId: string,
  studentMessage: string,
  responseLanguage: LessonLanguage,
  responseMode: Mode,
  history: History,
): ContextualTutorRequest {
  const { lesson, sectionId, item } = focus;
  const section = lesson.sections.find((s) => s.id === sectionId);
  if (!section?.paragraphs.length) throw unavailable();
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
    relevantOriginalExcerpts: retrieve(focus, studentMessage),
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
  ): Promise<TutorResponse> {
    const input = buildContext(focus, id, message, language, mode, history);
    if (focus.lesson.source === 'demo' && !online) return demoGuide(focus, input);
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
