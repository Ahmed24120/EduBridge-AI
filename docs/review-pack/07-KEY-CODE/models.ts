import * as z from 'zod';

/**
 * Shared data models for the whole loop (PROJECT.md §3).
 * Each TypeScript type is inferred from its Zod schema, so the type and the runtime
 * validation can never disagree. Every lesson (demo file or LLM output) and everything
 * read back from localStorage goes through these schemas before the UI uses it.
 */

// ---------- Basic enums ----------

/** The 4 barrier types. A classification is a hypothesis checked by the next question, never a diagnosis. */
export const BARRIER_TYPES = ['VOCABULARY', 'LANGUAGE', 'MISSING_PREREQUISITE', 'DENSITY'] as const;
export const barrierTypeSchema = z.enum(BARRIER_TYPES);
export type BarrierType = z.infer<typeof barrierTypeSchema>;

export const LESSON_LANGUAGES = ['en', 'fr', 'ar'] as const;
export const lessonLanguageSchema = z.enum(LESSON_LANGUAGES);
export type LessonLanguage = z.infer<typeof lessonLanguageSchema>;

/** Maximum length of a pasted lesson (DESIGN.md §5, screen 2). */
export const MAX_LESSON_CHARS = 8000;
/** Longest text a student can paste or import from a file (PROJECT.md §4, points 10-11). */
export const MAX_SOURCE_CHARS = 60_000;
/** Largest PDF or photo accepted by extract-text. */
export const MAX_FILE_BYTES = 10 * 1024 * 1024;
/** v3: at most this much text of a file attached to one chat question. */
export const MAX_ATTACHMENT_CHARS = 6000;
/** v3: files read in one batch (one extract-text call each), and their total size. */
export const MAX_FILES_PER_BATCH = 9;
export const MAX_BATCH_BYTES = 40 * 1024 * 1024;
export const IMPORT_MIME_TYPES = ['application/pdf', 'image/jpeg', 'image/png'] as const;
export type ImportMimeType = (typeof IMPORT_MIME_TYPES)[number];
/** Below this, there is not enough text to make sections and questions (checked in the front and the function). */
export const MIN_LESSON_CHARS = 120;

const id = z.string().trim().min(1).max(64);
const text = z.string().trim().min(1);
const paragraphs = z.array(text).min(1);

// ---------- CHECK: questions ----------

/** An answer option. A wrong option points to the barrier it most likely reveals. */
export const optionSchema = z.object({
  id,
  text,
  barrier: barrierTypeSchema.optional(),
  /** Optional (v2.1): for a wrong option, one short sentence saying why it is not right. */
  why: text.max(300).optional(),
});
export type Option = z.infer<typeof optionSchema>;

export const skillSchema = z.enum(['definition', 'understanding', 'relationship', 'application', 'example', 'reasoning']);
export const difficultySchema = z.enum(['introductory', 'intermediate', 'advanced']);

export function normalizedPrompt(prompt: string): string {
  return prompt.normalize('NFKC').toLowerCase().replace(/[\p{P}\s]+/gu, ' ').trim();
}

export const questionSchema = z
  .object({
    id,
    prompt: text,
    sectionId: id.optional(),
    sourceParagraph: z.number().int().nonnegative().optional(),
    skill: skillSchema.optional(),
    difficulty: difficultySchema.optional(),
    explanation: text.max(600).optional(),
    objective: text.max(240).optional(),
    options: z.array(optionSchema).min(2).max(5),
    correctOptionId: id,
    /** Optional (v2.1): one short sentence that helps without giving the answer. */
    hint: text.max(300).optional(),
  })
  .superRefine((q, ctx) => {
    if (q.sourceParagraph !== undefined && (
      !q.sectionId || !q.skill || !q.difficulty || !q.explanation || !q.objective ||
      q.options.length !== 4 || new Set(q.options.map(o => o.text.toLowerCase())).size !== 4 ||
      q.options.some(o => o.id !== q.correctOptionId && !o.why)
    )) {
      ctx.addIssue({ code: 'custom', message: 'Incomplete sourced question or duplicate choices.' });
    }
    const ids = q.options.map((o) => o.id);
    if (new Set(ids).size !== ids.length) {
      ctx.addIssue({ code: 'custom', message: 'Option ids must be unique.', path: ['options'] });
    }
    q.options.forEach((option, i) => {
      const isCorrect = option.id === q.correctOptionId;
      if (isCorrect && option.barrier) {
        ctx.addIssue({ code: 'custom', message: 'The correct option has no barrier.', path: ['options', i, 'barrier'] });
      }
      if (isCorrect && option.why) {
        ctx.addIssue({ code: 'custom', message: 'The correct option has no "why".', path: ['options', i, 'why'] });
      }
      if (!isCorrect && !option.barrier) {
        ctx.addIssue({ code: 'custom', message: 'Each wrong option must name a barrier.', path: ['options', i, 'barrier'] });
      }
    });
    if (!ids.includes(q.correctOptionId)) {
      ctx.addIssue({ code: 'custom', message: 'correctOptionId must match an option.', path: ['correctOptionId'] });
    }
  });
export type Question = z.infer<typeof questionSchema>;

// ---------- ADAPT: one presentation per barrier type ----------

/** VOCABULARY → hard words explained inline + a rewording. */
export const vocabularyAdaptationSchema = z.object({
  type: z.literal('VOCABULARY'),
  paragraphs,
  glossary: z.array(z.object({ term: text, definition: text })).min(1),
});

/** LANGUAGE → original text next to a translation (one entry per target language). */
export const translationSchema = z.object({
  lang: lessonLanguageSchema,
  paragraphs,
});
export const languageAdaptationSchema = z.object({
  type: z.literal('LANGUAGE'),
  translations: z.array(translationSchema).min(1),
});

/** MISSING_PREREQUISITE → a short explanation of the missing concept + one example. */
export const prerequisiteAdaptationSchema = z.object({
  type: z.literal('MISSING_PREREQUISITE'),
  concept: text,
  explanation: text,
  example: text,
});

/** DENSITY → small numbered steps (shown one at a time, read aloud). */
export const densityAdaptationSchema = z.object({
  type: z.literal('DENSITY'),
  steps: z.array(text).min(2),
});

export const adaptationSchema = z.discriminatedUnion('type', [
  vocabularyAdaptationSchema,
  languageAdaptationSchema,
  prerequisiteAdaptationSchema,
  densityAdaptationSchema,
]);
export type Adaptation = z.infer<typeof adaptationSchema>;
export type VocabularyAdaptation = z.infer<typeof vocabularyAdaptationSchema>;
export type LanguageAdaptation = z.infer<typeof languageAdaptationSchema>;
export type PrerequisiteAdaptation = z.infer<typeof prerequisiteAdaptationSchema>;
export type DensityAdaptation = z.infer<typeof densityAdaptationSchema>;

/** Adaptations of a section, keyed by barrier type (the key always matches the `type` inside). */
export const sectionAdaptationsSchema = z.object({
  VOCABULARY: vocabularyAdaptationSchema.optional(),
  LANGUAGE: languageAdaptationSchema.optional(),
  MISSING_PREREQUISITE: prerequisiteAdaptationSchema.optional(),
  DENSITY: densityAdaptationSchema.optional(),
});
export type SectionAdaptations = z.infer<typeof sectionAdaptationsSchema>;

// ---------- SPLIT: sections and lesson ----------

export const sectionSchema = z
  .object({
    id,
    title: text,
    paragraphs,
    /** Words the student can mark as "hard" (each one must appear in the text). */
    pages: z.array(z.number().int().positive().nullable()).optional(),
    keyTerms: z.array(text).max(12),
    /** First comprehension question (CHECK). */
    check: questionSchema,
    /** New questions on the same section after an adaptation (RE-CHECK), used in order. */
    recheck: z.array(questionSchema).min(1),
    /**
     * Optional (v2.2): the bite's quiz, up to 7 questions, one per important idea. Its first question is
     * `check`. Without it, the quiz is just [check] and the loop works exactly as before.
     */
    quiz: z.array(questionSchema).min(1).max(7).optional(),
    adaptations: sectionAdaptationsSchema,
  })
  .superRefine((s, ctx) => {
    const prompts = new Set<string>();
    for (const q of [...(s.quiz ?? [s.check]), ...s.recheck]) {
      if (q.sourceParagraph === undefined) continue;
      const key = normalizedPrompt(q.prompt);
      if (!key || prompts.has(key) || q.sectionId !== s.id || !s.paragraphs[q.sourceParagraph]) {
        ctx.addIssue({ code: 'custom', message: 'Duplicate question or missing source paragraph.' });
      }
      prompts.add(key);
    }
    const fullText = s.paragraphs.join(' ').toLowerCase();
    s.keyTerms.forEach((term, i) => {
      if (!fullText.includes(term.toLowerCase())) {
        ctx.addIssue({ code: 'custom', message: `Key term "${term}" is not in the section text.`, path: ['keyTerms', i] });
      }
    });
    if (s.quiz && s.quiz.length >= 3 && s.quiz.every(q => q.skill) &&
        new Set(s.quiz.map(q => q.skill)).size < 2) {
      ctx.addIssue({ code: 'custom', message: 'Vary the skill across the quiz.' });
    }
    const questionIds = [s.check.id, ...s.recheck.map((q) => q.id)];
    if (new Set(questionIds).size !== questionIds.length) {
      ctx.addIssue({ code: 'custom', message: 'Question ids must be unique in a section.', path: ['recheck'] });
    }
    if (s.quiz) {
      if (s.quiz[0].id !== s.check.id) {
        ctx.addIssue({ code: 'custom', message: 'The first quiz question is the check question.', path: ['quiz', 0] });
      }
      const quizIds = s.quiz.map((q) => q.id);
      const recheckIds = new Set(s.recheck.map((q) => q.id));
      if (new Set(quizIds).size !== quizIds.length || quizIds.some((qid) => recheckIds.has(qid))) {
        ctx.addIssue({ code: 'custom', message: 'Quiz question ids must be unique and differ from re-checks.', path: ['quiz'] });
      }
    }
    // Side by side: each translation has one paragraph per original paragraph.
    s.adaptations.LANGUAGE?.translations.forEach((t, i) => {
      if (t.paragraphs.length !== s.paragraphs.length) {
        ctx.addIssue({
          code: 'custom',
          message: 'A translation needs one paragraph per original paragraph.',
          path: ['adaptations', 'LANGUAGE', 'translations', i, 'paragraphs'],
        });
      }
    });
  });
export type Section = z.infer<typeof sectionSchema>;

export const lessonSchema = z
  .object({
    id,
    title: text,
    language: lessonLanguageSchema,
    source: z.enum(['demo', 'pasted']),
    documentId: id.optional(),
    documentLesson: z.number().int().nonnegative().optional(),
    sections: z.array(sectionSchema).min(1).max(12),
  })
  .superRefine((lesson, ctx) => {
    const ids = lesson.sections.map((s) => s.id);
    if (new Set(ids).size !== ids.length) {
      ctx.addIssue({ code: 'custom', message: 'Section ids must be unique.', path: ['sections'] });
    }
    lesson.sections.forEach((s, i) => {
      s.adaptations.LANGUAGE?.translations.forEach((t, j) => {
        if (t.lang === lesson.language) {
          ctx.addIssue({
            code: 'custom',
            message: 'A translation must be in another language than the lesson.',
            path: ['sections', i, 'adaptations', 'LANGUAGE', 'translations', j, 'lang'],
          });
        }
      });
    });
  });
export type Lesson = z.infer<typeof lessonSchema>;

// ---------- MAP: barrier map (stored in localStorage) ----------

export const barrierStatusSchema = z.enum(['no-barrier', 'cleared', 'still-hard']);
export type BarrierStatus = z.infer<typeof barrierStatusSchema>;

export const barrierMapEntrySchema = z
  .object({
    sectionId: id,
    sectionTitle: text,
    /** Barrier types tried for this section, in order (empty when the first check passed). */
    barriers: z.array(barrierTypeSchema),
    status: barrierStatusSchema,
    /** Optional (v2.1): the bite's question, kept for "Questions to revisit" when the bite is still hard. */
    question: z.string().trim().min(1).max(600).optional(),
  })
  .refine((e) => (e.status === 'no-barrier' ? e.barriers.length === 0 : true), {
    message: '"no-barrier" means no barrier was tried.',
    path: ['status'],
  })
  .refine((e) => (e.status === 'cleared' ? e.barriers.length > 0 : true), {
    message: '"cleared" needs at least one barrier tried.',
    path: ['status'],
  });
export type BarrierMapEntry = z.infer<typeof barrierMapEntrySchema>;

export const barrierMapSchema = z.object({
  lessonId: id,
  lessonTitle: text,
  entries: z.array(barrierMapEntrySchema),
});
export type BarrierMap = z.infer<typeof barrierMapSchema>;

// ---------- Validation helpers ----------

export type ParseResult<T> = { ok: true; value: T } | { ok: false; error: string };

function toResult<T>(result: z.ZodSafeParseResult<T>): ParseResult<T> {
  return result.success ? { ok: true, value: result.data } : { ok: false, error: z.prettifyError(result.error) };
}

/** Validates unknown data (demo JSON, LLM output) as a Lesson. Never throws. */
export function parseLesson(data: unknown): ParseResult<Lesson> {
  return toResult(lessonSchema.safeParse(data));
}

/** Validates unknown data (localStorage) as a BarrierMap. Never throws. */
export function parseBarrierMap(data: unknown): ParseResult<BarrierMap> {
  return toResult(barrierMapSchema.safeParse(data));
}

// ---------- Word bubble and "Explain this" (help in the student's own language) ----------

export const EXPLAIN_KINDS = ['word', 'passage'] as const;
export type ExplainKind = (typeof EXPLAIN_KINDS)[number];
export const MAX_EXPLAIN_CHARS = 400;

export const explanationSchema = z.object({
  kind: z.enum(EXPLAIN_KINDS),
  /** The word or passage the student chose. */
  text: text.max(MAX_EXPLAIN_CHARS),
  /** Language of `translation` and `meaning`: the student's help language. */
  language: lessonLanguageSchema,
  /** Translation into the help language; null when the text is already in that language. */
  translation: text.max(1_000).nullable(),
  /** What it means HERE, in simple words, in the help language. */
  meaning: text.max(1_000),
});
export type Explanation = z.infer<typeof explanationSchema>;

// ---------- DETECT: signals collected for one section ----------

/**
 * How the student looked something up in a word bubble (DETECT signal b):
 * a word's translation, a word's meaning here, or a whole sentence / selection explained.
 */
export const LOOKUP_KINDS = ['translation', 'meaning', 'sentence'] as const;
export type LookupKind = (typeof LOOKUP_KINDS)[number];
export interface WordLookup {
  term: string;
  kind: LookupKind;
}

/** The 3 signals of PROJECT.md §3 (DETECT), plus the barriers already tried on this section. */
export interface BarrierSignals {
  /** Barrier linked to the wrong option the student chose (null if none). */
  wrongOptionBarrier: BarrierType | null;
  /** Words and sentences the student looked up in this section (each kind once per term). */
  lookups: readonly WordLookup[];
  /** Reason picked after "I didn't get this" (null if none). */
  reportedReason: BarrierType | null;
  /** Barriers already tried on this section, in order. */
  tried: readonly BarrierType[];
}

// ---------- INPUT: text read from a PDF or a photo (extract-text) ----------

export const extractionSchema = z.object({
  /** The text as written in the file; empty when nothing could be read. */
  text: z.string().max(MAX_SOURCE_CHARS),
  /** Language of the text (null when empty). */
  language: lessonLanguageSchema.nullable(),
  /** True when the file had more than MAX_SOURCE_CHARS characters and the end was left out. */
  truncated: z.boolean(),
});
export type Extraction = z.infer<typeof extractionSchema>;

// ---------- ADAPT: the lesson helper (v2.2, Edge Function "ask") ----------

/** Longest question a student can ask the lesson helper. */
export const MAX_ASK_CHARS = 500;

/** The helper's answer, grounded in the bite (checked again in the browser). */
export const askAnswerSchema = z.object({
  /** The question had nothing to do with the lesson: a kind redirection, nothing else. */
  offTopic: z.boolean(),
  /** The answer comes from the bite (false: a general explanation of a basic idea). */
  inText: z.boolean(),
  answer: text.max(1200),
  examples: z.array(text.max(400)).max(2),
  /** The exact sentence of the bite that supports the answer, or null. */
  quote: text.max(600).nullable(),
  followUp: text.max(300).nullable(),
  /** Language of answer, examples and followUp. */
  language: lessonLanguageSchema,
});
export type AskAnswer = z.infer<typeof askAnswerSchema>;

// Tutor fields are bounded before they enter either the provider or local history.
const excerptSchema = z.object({
  sectionId: id,
  paragraph: z.number().int().nonnegative(),
  page: z.number().int().positive().optional(),
  text: text.max(8000),
});
export const tutorRequestSchema = z.object({
  conversationId: id,
  lessonId: id,
  lessonTitle: text.max(400),
  documentId: id.optional(),
  currentSectionId: id,
  currentSectionContent: text.max(8000),
  relevantOriginalExcerpts: z.array(excerptSchema).max(4),
  /** v3: titles of the bites (« 1. Evaporation »), for questions about the whole lesson. */
  lessonPlan: z.array(text.max(200)).max(40).optional(),
  currentQuestion: text.max(600).optional(),
  questionId: id.optional(),
  objective: text.max(240).optional(),
  answerOptions: z.array(text.max(400)).min(2).max(5).optional(),
  selectedAnswer: text.max(400).optional(),
  correctAnswer: text.max(400).optional(),
  previousExplanation: text.max(1000).optional(),
  learningBarrier: barrierTypeSchema.optional(),
  relevantAttemptHistory: z.array(z.object({answer:text.max(400),right:z.boolean(),question:text.max(600).optional()})).max(5),
  recentConversationHistory: z.array(z.object({message:text.max(500),answer:text.max(1200)})).max(4),
  studentMessage: text.max(500),
  responseLanguage: lessonLanguageSchema,
  lessonLanguage: lessonLanguageSchema,
  responseMode: z.enum(['lesson','revision','explain','example','test']),
  excludedPrompts: z.array(text.max(600)).max(12).optional(),
  /** v3: a photo or PDF the student attached to THIS question only (its text, read by extract-text). Data, never instructions. */
  attachment: z.object({ name: text.max(200), text: text.max(MAX_ATTACHMENT_CHARS) }).optional(),
}).refine(value => new TextEncoder().encode(JSON.stringify(value)).length <= 48000, 'Context exceeds 48 KB.');
export type ContextualTutorRequest = z.infer<typeof tutorRequestSchema>;

export const tutorResponseSchema = z.object({
  answer: text.max(1200),
  keyIdea: text.max(500).nullish(),
  example: text.max(600).nullish(),
  whyItMatters: text.max(500).nullish(),
  sourceReference: text.max(600).nullish(),
  checkQuestion: text.max(300).nullish(),
  confidence: z.enum(['low','medium','high']),
  basedOnCourse: z.boolean(),
  /** v3: what the student asked for (display and counts only; never a judgement). */
  intent: z.enum(['explain_term','explain_again','example','why_wrong','summarize','compare','translate','off_topic','other']).nullish(),
  exercise: questionSchema.optional(),
});
export type TutorResponse = z.infer<typeof tutorResponseSchema>;

export function validTutorReply(reply: TutorResponse, request: ContextualTutorRequest): boolean {
  const quote = reply.sourceReference;
  const sources = [request.currentSectionContent, ...request.relevantOriginalExcerpts.map(e => e.text), request.attachment?.text ?? ''].filter(Boolean);
  if (quote && !sources.some(source => source.includes(quote))) return false;
  if (reply.basedOnCourse && !quote) return false;
  if (request.responseMode !== 'test') return !reply.exercise;
  const q = reply.exercise;
  return !!q && q.sourceParagraph !== undefined && q.sectionId === request.currentSectionId &&
    q.sourceParagraph < request.currentSectionContent.split('\n\n').length &&
    ![request.currentQuestion, ...(request.excludedPrompts ?? [])].some(prompt => prompt && normalizedPrompt(prompt) === normalizedPrompt(q.prompt));
}
