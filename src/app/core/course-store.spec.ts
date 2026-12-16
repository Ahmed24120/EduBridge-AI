import { TestBed } from '@angular/core/testing';
import { CourseStore } from './course-store';

describe('CourseStore (v3: a course of several documents)', () => {
  const doc = (name: string, hash: string) =>
    ({ name, type: 'lesson', hash, language: 'en', text: `Text of ${name}.`, truncated: false }) as const;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({});
  });

  it('two files read at the same time join one course; the same file twice is ignored; siblings are the others', async () => {
    const store = TestBed.inject(CourseStore);
    const [a] = await Promise.all([store.add(doc('a.pdf', 'h1')), store.add(doc('b.pdf', 'h2'))]);
    const again = await store.add(doc('a again.pdf', 'h1'));
    expect(store.courses().length).toBe(1);
    expect(again).toEqual({ status: 'duplicate', doc: a.doc });
    expect(store.current()!.documents.map((d) => d.name)).toEqual(['a.pdf', 'b.pdf']);
    expect(store.siblings(a.doc.id).map((d) => d.name)).toEqual(['b.pdf']);
    expect(store.siblings(undefined)).toEqual([]);
  });

  it('a new course keeps the old one; the type can change; delete my data empties everything', async () => {
    const store = TestBed.inject(CourseStore);
    const first = await store.add(doc('a.pdf', 'h1'));
    store.newCourse();
    await store.add(doc('exam.pdf', 'h1'));
    expect(store.courses().length).toBe(2);
    await store.setType(store.current()!.documents[0].id, 'exam');
    expect(store.current()!.documents[0].type).toBe('exam');
    expect(store.siblings(first.doc.id)).toEqual([]);
    expect(await store.clear()).toBe(true);
    expect(store.courses()).toEqual([]);
  });
});
