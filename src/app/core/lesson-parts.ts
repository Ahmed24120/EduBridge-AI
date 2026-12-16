import { Injectable, computed, inject, signal } from '@angular/core';
import { LessonFlowService } from '../flow/lesson-flow.service';
import { LessonLanguage } from '../shared/models';
import { LessonAnalyzer } from './lesson-analyzer';
import { attachSource, documentLessons, documentSchema, StudyDocument } from './study-document';
import { detectLanguage } from '../shared/language';

const key = 'edubridge.document';
function restore(): StudyDocument | null {
  try {
    return documentSchema.safeParse(JSON.parse(localStorage.getItem(key) ?? 'null')).data ?? null;
  } catch {
    return null;
  }
}

@Injectable({ providedIn: 'root' })
export class LessonParts {
  private readonly analyzer = inject(LessonAnalyzer);
  private readonly flow = inject(LessonFlowService);
  private readonly source = signal(restore());
  private request = 0;
  readonly storageFailed = signal(false);
  readonly document = computed(() => {
    const source = this.source();
    return source && source.lessonId === this.flow.lesson()?.id ? source : null;
  });
  readonly current = computed(() => {
    const doc = this.document();
    return doc && doc.count > 1 ? { index: doc.part, count: doc.count } : null;
  });
  readonly hasNext = computed(() => {
    const doc = this.document();
    return (
      !!doc && (doc.part + 1 < doc.count || doc.index + 1 < documentLessons(doc.source).length)
    );
  });

  async start(
    source: string,
    language: LessonLanguage,
    partIndex = 0,
    index = 0,
    id: string = crypto.randomUUID(),
  ): Promise<void> {
    const version = ++this.request;
    const entries = documentLessons(source);
    const entry = entries[index];
    if (!entry) throw new Error('Missing lesson');
    const { lesson, part } = await this.analyzer.analyze(entry.text, language, partIndex);
    if (version !== this.request) return;
    const linked = attachSource(lesson, entry, id, index);
    const doc = { source, id, index, part: part.index, count: part.count, lessonId: lesson.id };
    this.source.set(doc);
    try {
      localStorage.setItem(key, JSON.stringify(doc));
      if (part.count > 1) localStorage.setItem('edubridge.source.' + id, JSON.stringify(doc));
      localStorage.setItem('edubridge.lesson.' + linked.id, JSON.stringify(linked));
    } catch {
      this.storageFailed.set(true);
    }
    this.flow.start(linked);
  }

  async next(): Promise<void> {
    const doc = this.document();
    if (!doc || !this.hasNext()) return;
    const same = doc.part + 1 < doc.count;
    const index = same ? doc.index : doc.index + 1;
    const next = documentLessons(doc.source)[index];
    await this.start(
      doc.source,
      detectLanguage(next.text) ?? 'en',
      same ? doc.part + 1 : 0,
      index,
      doc.id,
    );
  }
}
