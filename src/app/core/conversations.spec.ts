import { TestBed } from '@angular/core/testing';
import { getDemoLesson } from '../demo/demo-lessons';
import { Conversations, MAX_CONVERSATIONS } from './conversations';

describe('Conversations (v3: bounded history, delayed writes)', () => {
  const lesson = getDemoLesson('water-cycle')!;
  const turn = (at: number) => ({
    message: 'Why?',
    reply: { answer: 'Because.', confidence: 'high' as const, basedOnCourse: false },
    language: 'en' as const,
    offline: false,
    at,
  });

  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    TestBed.configureTestingModule({});
  });
  afterEach(() => vi.useRealTimers());

  it('keeps the 30 most recent conversations and writes once after a burst of changes', () => {
    const store = TestBed.inject(Conversations);
    const setItem = vi.spyOn(Storage.prototype, 'setItem');
    for (let i = 0; i < MAX_CONVERSATIONS + 5; i++) {
      store.append(store.start({ lesson, sectionId: lesson.sections[0].id }), turn(i));
    }
    expect(store.all()).toHaveLength(MAX_CONVERSATIONS);
    expect(store.all()[0].turns[0].at).toBe(MAX_CONVERSATIONS + 4); // the newest first
    expect(setItem).not.toHaveBeenCalled();
    vi.advanceTimersByTime(400);
    expect(setItem).toHaveBeenCalledTimes(1);
    expect(JSON.parse(localStorage.getItem('edubridge.conversations')!)).toHaveLength(MAX_CONVERSATIONS);
    setItem.mockRestore();
  });

  it('« Delete my data »: a waiting write is dropped, nothing comes back', () => {
    const store = TestBed.inject(Conversations);
    store.append(store.start({ lesson, sectionId: lesson.sections[0].id }), turn(1));
    store.discardPending();
    localStorage.clear();
    vi.advanceTimersByTime(1000);
    expect(localStorage.getItem('edubridge.conversations')).toBeNull();
  });
});
