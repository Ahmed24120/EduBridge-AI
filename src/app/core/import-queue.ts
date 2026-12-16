import { LiveAnnouncer } from '@angular/cdk/a11y';
import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { AiError, CANCELLED, LIMIT_MESSAGE } from './ai-api';
import { ConnectivityService } from './connectivity.service';
import { CourseStore, DocType, fileHash } from './course-store';
import { TextExtractor, fileProblem } from './text-extractor';
import { MAX_BATCH_BYTES, MAX_FILES_PER_BATCH } from '../shared/models';

export type ItemState = 'waiting' | 'reading' | 'ready' | 'error';
export interface QueueItem {
  id: string;
  file: File;
  type: DocType;
  state: ItemState;
  message: string;
  /** The course document made from this file, once read. */
  docId?: string;
}

export const TOO_MANY = `You can add up to ${MAX_FILES_PER_BATCH} files at a time. Add the other files after this batch.`;
export const OFFLINE_PAUSE = "You're offline. Your files stay in this list and will continue when you're back online.";
export const BATCH_TOO_BIG = 'These files are too big together (40 MB at most). Send them in two batches.';

/**
 * v3 (PLAN-V3 §4.6): up to 9 files read two at a time with extract-text. Each file has its own
 * state; one error never stops the others. A rate limit (429) pauses the whole queue calmly,
 * nothing is lost. Each read file becomes a document of the current course.
 */
@Injectable({ providedIn: 'root' })
export class ImportQueue {
  private readonly extractor = inject(TextExtractor);
  private readonly courses = inject(CourseStore);
  private controller: AbortController | null = null;
  private readonly announcer = inject(LiveAnnouncer);

  constructor() {
    const connection = inject(ConnectivityService);
    // The connection is back: the files that were waiting continue (no question is ever re-sent, only this list).
    effect(() => {
      if (connection.reconnected() === 0) return;
      untracked(() => {
        if (!this.pausedOffline() || this.running() || !this.waitingCount()) return;
        void this.announcer.announce('Reading your files again.');
        void this.start();
      });
    });
  }

  readonly items = signal<QueueItem[]>([]);
  /** Files left out of the batch (over 9), named for the student. */
  readonly leftOut = signal<string[]>([]);
  readonly running = signal(false);
  /** Set when the AI limit stopped the queue: « Continue later ». */
  readonly paused = signal('');
  /** The pause is because there is no connection: the queue continues by itself when it comes back. */
  readonly pausedOffline = signal(false);
  readonly notice = signal('');
  readonly readyCount = computed(() => this.items().filter((i) => i.state === 'ready').length);
  readonly waitingCount = computed(() => this.items().filter((i) => i.state === 'waiting').length);

  /** Adds chosen files: the first 9 are kept; type and size problems show on their own line. */
  add(files: readonly File[]): void {
    const room = MAX_FILES_PER_BATCH - this.items().filter((i) => i.state !== 'ready').length;
    const kept = files.slice(0, Math.max(0, room));
    this.leftOut.set(files.slice(kept.length).map((f) => f.name));
    const total = [...this.items().map((i) => i.file), ...kept].reduce((n, f) => n + f.size, 0);
    if (total > MAX_BATCH_BYTES) {
      this.notice.set(BATCH_TOO_BIG);
      return;
    }
    this.notice.set('');
    this.items.update((all) => [
      ...all,
      ...kept.map((file) => {
        const problem = fileProblem(file);
        return {
          id: crypto.randomUUID(),
          file,
          type: /exam|test|examen|امتحان|اختبار/i.test(file.name) ? 'exam' : 'lesson',
          state: problem ? 'error' : 'waiting',
          message: problem ?? '',
        } satisfies QueueItem;
      }),
    ]);
  }

  setType(id: string, type: DocType): void {
    this.update(id, { type });
  }

  remove(id: string): void {
    if (this.items().find((i) => i.id === id)?.state === 'reading') return;
    this.items.update((all) => all.filter((i) => i.id !== id));
  }

  retry(id: string): void {
    this.update(id, { state: 'waiting', message: '' });
    void this.start();
  }

  /** Clears the finished lines (the documents stay in the course). */
  clearDone(): void {
    this.items.update((all) => all.filter((i) => i.state !== 'ready'));
    this.leftOut.set([]);
  }

  cancel(): void {
    this.controller?.abort();
  }

  /** Reads the waiting files, two at a time. */
  async start(): Promise<void> {
    if (this.running()) return;
    this.paused.set('');
    this.pausedOffline.set(false);
    this.running.set(true);
    const controller = new AbortController();
    this.controller = controller;
    const worker = async () => {
      while (!controller.signal.aborted && !this.paused()) {
        const item = this.items().find((i) => i.state === 'waiting');
        if (!item) return;
        this.update(item.id, { state: 'reading', message: '' });
        await this.read(item, controller.signal);
      }
    };
    try {
      await Promise.all([worker(), worker()]);
    } finally {
      this.running.set(false);
      this.controller = null;
    }
  }

  private async read(item: QueueItem, signal: AbortSignal): Promise<void> {
    try {
      // The same file twice: no AI use, it is already in the course.
      const hash = await fileHash(item.file);
      const known = await this.courses.find(hash);
      if (known) {
        this.update(item.id, { state: 'ready', docId: known.id, message: 'Already in this course.' });
        return;
      }
      const extraction = await this.extractor.extract(item.file, signal);
      const current = this.items().find((i) => i.id === item.id);
      if (!current) return;
      const result = await this.courses.add({
        name: item.file.name.slice(0, 200),
        type: current.type,
        hash,
        language: extraction.language ?? 'en',
        text: extraction.text,
        truncated: extraction.truncated,
      });
      this.update(item.id, {
        state: 'ready',
        docId: result.doc.id,
        message: result.status === 'duplicate' ? 'Already in this course.' : extraction.truncated ? 'Only the beginning was kept.' : '',
      });
    } catch (error) {
      const message = error instanceof AiError ? error.message : 'We couldn’t read this file. Try again.';
      if (error instanceof AiError && error.kind === 'offline') {
        // No connection: stop calmly, this file waits with the others, nothing is lost.
        this.paused.set(OFFLINE_PAUSE);
        this.pausedOffline.set(true);
        this.update(item.id, { state: 'waiting', message: '' });
        return;
      }
      if (error instanceof AiError && error.kind === 'busy') {
        // The AI limit: stop calmly, this file waits with the others.
        this.paused.set(error.kind === 'busy' ? error.message : LIMIT_MESSAGE);
        this.update(item.id, { state: 'waiting', message: '' });
        return;
      }
      if (message === CANCELLED || signal.aborted) {
        this.update(item.id, { state: 'waiting', message: '' });
        return;
      }
      this.update(item.id, { state: 'error', message });
    }
  }

  private update(id: string, change: Partial<QueueItem>): void {
    this.items.update((all) => all.map((i) => (i.id === id ? { ...i, ...change } : i)));
  }
}
