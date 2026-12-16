import { Injectable, computed, signal } from '@angular/core';
import * as z from 'zod';
import { lessonLanguageSchema, MAX_SOURCE_CHARS } from '../shared/models';

/**
 * v3 (PLAN-V3 §4.6): a course groups the documents a student sent (lesson, exam, exercises, notes).
 * Kept in IndexedDB on this device only: 9 texts of 60,000 characters would not fit well in
 * localStorage next to the conversations. Older single documents (`edubridge.document`,
 * `edubridge.source.*`, `edubridge.lesson.*`) are not touched and keep working.
 */
export const DOC_TYPES = ['lesson', 'exam', 'exercises', 'notes'] as const;
export type DocType = (typeof DOC_TYPES)[number];
export const DOC_TYPE_LABELS: Record<DocType, string> = {
  lesson: 'Lesson',
  exam: 'Exam',
  exercises: 'Exercises',
  notes: 'Notes',
};

const docSchema = z.object({
  id: z.string().min(1).max(64),
  name: z.string().min(1).max(200),
  type: z.enum(DOC_TYPES),
  hash: z.string().max(80),
  language: lessonLanguageSchema,
  text: z.string().max(MAX_SOURCE_CHARS),
  truncated: z.boolean(),
  addedAt: z.number(),
});
const courseSchema = z.object({
  schemaVersion: z.literal(1),
  id: z.string().min(1).max(64),
  title: z.string().min(1).max(200),
  createdAt: z.number(),
  documents: z.array(docSchema).max(200),
});
export type CourseDoc = z.infer<typeof docSchema>;
export type Course = z.infer<typeof courseSchema>;

const DB = 'edubridge.courses.v1';
const STORE = 'courses';
const CURRENT_KEY = 'edubridge.course';

function request<T>(operation: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    operation.onsuccess = () => resolve(operation.result);
    operation.onerror = () => reject(operation.error);
  });
}

/** SHA-256 of the file bytes: the same file sent twice to a course is ignored. */
export async function fileHash(file: Blob): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

@Injectable({ providedIn: 'root' })
export class CourseStore {
  private database?: Promise<IDBDatabase>;
  readonly courses = signal<Course[]>([]);
  readonly currentId = signal<string | null>(this.readCurrent());
  readonly current = computed(() => this.courses().find((c) => c.id === this.currentId()) ?? null);
  /** IndexedDB refused to save: the documents stay for this visit only. */
  readonly storageFailed = signal(false);
  readonly ready: Promise<void>;

  constructor() {
    this.ready = this.load();
  }

  /** The other documents of the course that holds this document (for the lesson helper's search). */
  siblings(documentId: string | undefined): CourseDoc[] {
    if (!documentId) return [];
    const course = this.courses().find((c) => c.documents.some((d) => d.id === documentId));
    return course ? course.documents.filter((d) => d.id !== documentId) : [];
  }

  /** The document of the current course made from these bytes, if any (checked before any AI call). */
  async find(hash: string): Promise<CourseDoc | null> {
    await this.ready;
    return this.current()?.documents.find((d) => d.hash === hash) ?? null;
  }

  /** Adds a read document to the current course (a new course if there is none). Same file twice: 'duplicate'. */
  async add(doc: Omit<CourseDoc, 'id' | 'addedAt'>): Promise<{ status: 'added' | 'duplicate'; doc: CourseDoc }> {
    await this.ready;
    let course = this.current();
    const existing = course?.documents.find((d) => d.hash === doc.hash);
    if (existing) return { status: 'duplicate', doc: existing };
    const added: CourseDoc = { ...doc, id: crypto.randomUUID(), addedAt: Date.now() };
    course = course
      ? { ...course, documents: [...course.documents, added] }
      : { schemaVersion: 1, id: crypto.randomUUID(), title: doc.name, createdAt: Date.now(), documents: [added] };
    // Chosen before the write: two files read at the same time join the same course.
    this.select(course.id);
    await this.save(course);
    return { status: 'added', doc: added };
  }

  async setType(docId: string, type: DocType): Promise<void> {
    const course = this.current();
    if (!course) return;
    await this.save({ ...course, documents: course.documents.map((d) => (d.id === docId ? { ...d, type } : d)) });
  }

  async removeDocument(docId: string): Promise<void> {
    const course = this.current();
    if (!course) return;
    await this.save({ ...course, documents: course.documents.filter((d) => d.id !== docId) });
  }

  /** « Start a new course »: the next files go to a new course; the old one is kept. */
  newCourse(): void {
    this.select(null);
  }

  select(id: string | null): void {
    this.currentId.set(id);
    try {
      if (id) localStorage.setItem(CURRENT_KEY, id);
      else localStorage.removeItem(CURRENT_KEY);
    } catch {
      /* chosen for this visit */
    }
  }

  /** « Delete my data »: every course of this browser. */
  async clear(): Promise<boolean> {
    this.courses.set([]);
    try {
      const store = await this.store('readwrite');
      await request(store.clear());
      return true;
    } catch {
      return !('indexedDB' in globalThis);
    }
  }

  private async save(course: Course): Promise<void> {
    this.courses.update((all) => [...all.filter((c) => c.id !== course.id), course]);
    try {
      const store = await this.store('readwrite');
      await request(store.put(course));
    } catch {
      this.storageFailed.set(true);
    }
  }

  private async load(): Promise<void> {
    try {
      const store = await this.store('readonly');
      const rows: unknown[] = await request(store.getAll());
      // Anything that does not read back correctly is ignored, never shown.
      const valid = rows.flatMap((row) => courseSchema.safeParse(row).data ?? []);
      this.courses.update((mine) => [...valid.filter((c) => !mine.some((m) => m.id === c.id)), ...mine]);
    } catch {
      /* no IndexedDB (private mode, tests): courses live for this visit */
    }
  }

  private store(mode: IDBTransactionMode): Promise<IDBObjectStore> {
    if (!('indexedDB' in globalThis)) return Promise.reject(new Error('no IndexedDB'));
    if (!this.database) {
      const open = indexedDB.open(DB, 1);
      open.onupgradeneeded = () => open.result.createObjectStore(STORE, { keyPath: 'id' });
      this.database = request(open);
    }
    return this.database.then((db) => db.transaction(STORE, mode).objectStore(STORE));
  }

  private readCurrent(): string | null {
    try {
      return localStorage.getItem(CURRENT_KEY);
    } catch {
      return null;
    }
  }
}
