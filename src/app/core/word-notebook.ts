import { DOCUMENT, Injectable, computed, inject, signal } from '@angular/core';
import * as z from 'zod';
import { LessonLanguage, lessonLanguageSchema } from '../shared/models';

export const WORD_NOTEBOOK_STORAGE_KEY = 'edubridge.words';
/** The notebook keeps the newest words only (localStorage is small and this is a study aid, not an archive). */
export const MAX_SAVED_WORDS = 300;
export const DAY_MS = 24 * 60 * 60 * 1000;
/** Days until the next review after the 1st, 2nd and 3rd "Yes" in a row (then it stays at 7). */
export const REVIEW_DAYS = [1, 3, 7] as const;

/** A word the student looked up. Stored on this device only: no account, no server. */
export const savedWordSchema = z.object({
  /** Same word + same languages = same entry. */
  id: z.string().min(1).max(300),
  text: z.string().trim().min(1).max(200),
  textLanguage: lessonLanguageSchema,
  helpLanguage: lessonLanguageSchema,
  translation: z.string().nullable(),
  meaning: z.string().nullable(),
  lessonTitle: z.string().max(200),
  addedAt: z.number(),
  /** When the word is due for review (a new word is due at once). */
  dueAt: z.number(),
  /** "Yes, I remember" answers in a row. */
  streak: z.number().int().min(0).max(1000),
});
export type SavedWord = z.infer<typeof savedWordSchema>;

export interface NewWord {
  text: string;
  textLanguage: LessonLanguage;
  helpLanguage: LessonLanguage;
  translation: string | null;
  meaning: string | null;
  lessonTitle: string;
}

export function wordId(text: string, textLanguage: LessonLanguage, helpLanguage: LessonLanguage): string {
  return `${text.trim().toLowerCase()}|${textLanguage}|${helpLanguage}`;
}

/**
 * Very simple spaced review (PROJECT.md §4, point 15): "Yes" → seen again after 1, then 3, then 7 days;
 * "Not yet" → starts again, seen tomorrow. These numbers are our choice, not a result of a study.
 */
export function reviewed(word: SavedWord, remembered: boolean, now: number): SavedWord {
  const streak = remembered ? word.streak + 1 : 0;
  const days = remembered ? REVIEW_DAYS[Math.min(streak, REVIEW_DAYS.length) - 1] : REVIEW_DAYS[0];
  return { ...word, streak, dueAt: now + days * DAY_MS };
}

export function isDue(word: SavedWord, now: number): boolean {
  return word.dueAt <= now;
}

/** "Ready to review" or "Next review in 3 days", for the list. */
export function reviewStatus(word: SavedWord, now: number): string {
  if (isDue(word, now)) return 'Ready to review';
  const days = Math.ceil((word.dueAt - now) / DAY_MS);
  return `Next review in ${days} ${days === 1 ? 'day' : 'days'}`;
}

/**
 * The words list, kept in localStorage. What is read back is checked again (storage can be edited
 * or corrupted): invalid entries are dropped, never shown.
 */
@Injectable({ providedIn: 'root' })
export class WordNotebook {
  private readonly storage = inject(DOCUMENT).defaultView?.localStorage ?? null;
  private readonly list = signal<SavedWord[]>(this.load());

  /** Newest first. */
  readonly words = computed(() => [...this.list()].sort((a, b) => b.addedAt - a.addedAt));
  readonly count = computed(() => this.list().length);

  /** Saves a word; the same word again only refreshes its translation and meaning (its review stays). */
  add(word: NewWord, now = Date.now()): void {
    const id = wordId(word.text, word.textLanguage, word.helpLanguage);
    const existing = this.list().find((w) => w.id === id);
    if (existing) {
      this.set(
        this.list().map((w) =>
          w.id === id
            ? { ...w, translation: word.translation ?? w.translation, meaning: word.meaning ?? w.meaning }
            : w,
        ),
      );
      return;
    }
    const entry: SavedWord = { ...word, text: word.text.trim(), id, addedAt: now, dueAt: now, streak: 0 };
    const next = [...this.list(), entry].sort((a, b) => b.addedAt - a.addedAt).slice(0, MAX_SAVED_WORDS);
    this.set(next);
  }

  remove(id: string): void {
    this.set(this.list().filter((w) => w.id !== id));
  }

  /** Words due for review, the longest waiting first. */
  due(now = Date.now()): SavedWord[] {
    return this.list()
      .filter((w) => isDue(w, now))
      .sort((a, b) => a.dueAt - b.dueAt);
  }

  dueCount(now = Date.now()): number {
    return this.due(now).length;
  }

  /** The student's answer to a card. */
  answer(id: string, remembered: boolean, now = Date.now()): void {
    this.set(this.list().map((w) => (w.id === id ? reviewed(w, remembered, now) : w)));
  }

  private set(words: SavedWord[]): void {
    this.list.set(words);
    try {
      this.storage?.setItem(WORD_NOTEBOOK_STORAGE_KEY, JSON.stringify(words));
    } catch {
      // Storage full or blocked: the words still work for this visit.
    }
  }

  private load(): SavedWord[] {
    try {
      const raw = this.storage?.getItem(WORD_NOTEBOOK_STORAGE_KEY);
      if (!raw) return [];
      const data: unknown = JSON.parse(raw);
      if (!Array.isArray(data)) return [];
      return data
        .map((item) => savedWordSchema.safeParse(item))
        .filter((result) => result.success)
        .map((result) => result.data)
        .slice(0, MAX_SAVED_WORDS);
    } catch {
      return [];
    }
  }
}
