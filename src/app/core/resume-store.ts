import { DOCUMENT, Injectable, inject } from '@angular/core';
import * as z from 'zod';
import type { FlowState } from '../flow/lesson-flow';
import { getDemoLesson } from '../demo/demo-lessons';
import { BarrierMapEntry, Lesson, barrierMapEntrySchema, parseLesson } from '../shared/models';
import { StoragePersistence } from './storage-persistence';

export const RESUME_STORAGE_KEY = 'edubridge.resume';

/** Where the student stopped: the bite they were on, and the barrier map so far. */
export interface ResumePoint {
  lesson: Lesson;
  /** Index of the bite to start again from (its text, not the middle of its question). */
  sectionIndex: number;
  entries: BarrierMapEntry[];
  savedAt: number;
  quiz?: z.infer<typeof quizCheckpoint>;

}

const quizCheckpoint = z.object({
  phase: z.enum(['check', 'answered']),
  answers: z.array(z.object({questionId:z.string(),optionId:z.string()})).max(7),
  lookups: z.array(z.object({term:z.string(),kind:z.enum(['translation','meaning','sentence'])})),
});

const storedSchema = z.object({
  version: z.literal(1),
  lessonId: z.string().min(1).max(64),
  source: z.enum(['demo', 'pasted']),
  /** Only pasted lessons keep their content here; a demo lesson is read again from the app. */
  lesson: z.unknown().optional(),
  sectionIndex: z.number().int().min(0),
  entries: z.array(barrierMapEntrySchema),
  savedAt: z.number(),
  quiz: quizCheckpoint.optional().catch(undefined),
});

/**
 * "Continue where you left off": one lesson in progress, kept in localStorage on this device only
 * (no account, no server). A pasted lesson is kept as the student's own text so they can come back to it.
 * What is read back is checked again; anything wrong is ignored, never shown.
 */
@Injectable({ providedIn: 'root' })
export class ResumeStore {
  private readonly storage = inject(DOCUMENT).defaultView?.localStorage ?? null;
  private readonly persistence = inject(StoragePersistence);

  save(lesson: Lesson, sectionIndex: number, entries: readonly BarrierMapEntry[], now = Date.now(), state?:FlowState): void {
    try {
      this.storage?.setItem(
        RESUME_STORAGE_KEY,
        JSON.stringify({
          version: 1,
          lessonId: lesson.id,
          source: lesson.source,
          lesson: lesson.source === 'pasted' ? lesson : undefined,
          sectionIndex,
          entries,
          savedAt: now,
          quiz: state && (state.phase === 'check' || state.phase === 'answered') ? {
            phase: state.phase, answers: state.quizAnswers, lookups: state.lookups,
          } : undefined,
        }),
      );
      // The first lesson is on the device: ask the browser to keep it (once, quietly).
      this.persistence.request();
    } catch {
      // Storage full or blocked: the lesson still works for this visit.
    }
  }

  load(): ResumePoint | null {
    try {
      const raw = this.storage?.getItem(RESUME_STORAGE_KEY);
      if (!raw) return null;
      const stored = storedSchema.safeParse(JSON.parse(raw));
      if (!stored.success) return null;
      const { source, lessonId, sectionIndex, entries, savedAt } = stored.data;

      let lesson: Lesson | undefined;
      if (source === 'demo') {
        lesson = getDemoLesson(lessonId);
      } else {
        const parsed = parseLesson(stored.data.lesson);
        lesson = parsed.ok ? parsed.value : undefined;
      }
      if (!lesson || lesson.id !== lessonId) return null;
      // One barrier-map entry per finished bite, and the bite must exist.
      if (sectionIndex >= lesson.sections.length || entries.length !== sectionIndex) return null;
      return { lesson, sectionIndex, entries, savedAt, quiz:stored.data.quiz };
    } catch {
      return null;
    }
  }

  clear(): void {
    try {
      this.storage?.removeItem(RESUME_STORAGE_KEY);
    } catch {
      // ignore
    }
  }
}
